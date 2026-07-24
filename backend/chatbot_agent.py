"""AI Marketing Business Advisor chat -- not a general chatbot.

Every answer is built from the same, already-computed KFIM decision data the
rest of the app uses (decision, root cause, recommendations, impact,
confidence, KPIs) and rendered through a fixed template: Decision -> Why ->
Action -> Expected Impact -> Confidence -> Technical Evidence. The LLM is
only used to figure out *which* campaign/category the user is asking about
(intent routing) -- it never generates the numbers, the structure, or the
content of the answer. If intent extraction is unavailable or unclear, a
keyword-based fallback takes over. Nothing here is ever invented: if there's
no matching campaign or no data, the advisor says so explicitly.
"""

import json
import logging
import os
import re

from dotenv import load_dotenv
from sqlalchemy.orm import Session
from google import genai

import dashboard_service

load_dotenv()

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
MODEL_NAME = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")

_client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None

DECISION_DOT = {"KILL": "🔴", "FIX": "🟠", "INVEST": "🟢", "MONITOR": "⚪"}

NOT_ENOUGH_EVIDENCE = "Not enough evidence to make a reliable recommendation."

GREETING_REPLY = (
    "I'm your AI Marketing Advisor. Ask me things like:\n"
    "• Which campaign should I fix?\n"
    "• Which campaign should I stop?\n"
    "• What should I do today?"
)

OFF_TOPIC_REPLY = (
    "I only help with decisions about your uploaded marketing campaigns.\n"
    "Try: \"Which campaign should I fix?\" or \"What should I do today?\""
)

_NAME_STOPWORDS = {
    "the", "a", "an", "ads", "ad", "campaign", "campaigns", "launch", "promo",
    "teaser", "daily", "deals", "new", "generic", "keywords", "store",
}


def _impact_line(impact: dict) -> str:
    value = impact.get("value")
    if impact["type"] == "savings" and value:
        return f"💰 Save about ${value:,.0f}/month"
    if impact["type"] == "revenue_lift" and value:
        return f"📈 Gain approximately ${value:,.0f} extra revenue/month"
    if impact["type"] == "lead_increase" and value:
        return f"📈 Gain approximately {value:.0f} more leads/month"
    return "Not enough data yet to estimate impact."


def _format_card(card: dict) -> str:
    dot = DECISION_DOT.get(card["decision"], "⚪")

    bullets = (card.get("problem_bullets") or [])[:3] or [card["root_cause"]["label"]]
    why = "\n".join(f"• {b}" for b in bullets)

    actions = []
    if card.get("budget_transfer"):
        actions.append(card["budget_transfer"]["suggestion"])
    for rec in card.get("recommendations", []):
        if rec["action"] not in actions:
            actions.append(rec["action"])
    action_lines = "\n".join(f"✅ {a}" for a in actions[:3])

    kpis = card["kpis"]
    roi = f"{kpis['roi']:.1f}%" if kpis["roi"] is not None else "-"
    roas = f"{kpis['roas']:.2f}x" if kpis["roas"] is not None else "-"
    ctr = f"{kpis['ctr']:.1f}%" if kpis["ctr"] is not None else "-"
    conv = f"{kpis['conversion_rate']:.1f}%" if kpis["conversion_rate"] is not None else "-"
    cpa = f"${kpis['cpa']:.2f}" if kpis["cpa"] is not None else "-"

    return (
        f"{dot} **{card['decision']}**\n"
        f"**{card['campaign_name']}**\n\n"
        f"**Why**\n{why}\n\n"
        f"**Action**\n{action_lines}\n\n"
        f"**Expected Impact**\n{_impact_line(card['impact'])}\n\n"
        f"**Confidence**\n{round(card['confidence'] * 100)}%\n\n"
        f"Technical Evidence: ROI {roi} • ROAS {roas} • CTR {ctr} • Conv. Rate {conv} • CPA {cpa}"
    )


def _keyword_intent(message: str, campaign_names: list) -> dict:
    lower = message.lower()

    for name in campaign_names:
        if name.lower() in lower:
            return {"intent": "specific_campaign", "campaign_name": name, "category": None}

    # Partial match: any distinctive word from a campaign name (e.g. "tiktok",
    # "newsletter") mentioned in the message, ignoring generic filler words.
    message_words = set(re.findall(r"[a-z0-9]+", lower))
    best_match, best_overlap = None, 0
    for name in campaign_names:
        name_words = set(re.findall(r"[a-z0-9]+", name.lower())) - _NAME_STOPWORDS
        overlap = len(name_words & message_words)
        if overlap > best_overlap:
            best_overlap, best_match = overlap, name
    if best_match:
        return {"intent": "specific_campaign", "campaign_name": best_match, "category": None}

    if any(k in lower for k in ["kill", "stop", "pause", "cut", "waste"]):
        return {"intent": "category", "campaign_name": None, "category": "KILL"}
    if any(k in lower for k in ["fix", "improve", "optimi"]):
        return {"intent": "category", "campaign_name": None, "category": "FIX"}
    if any(k in lower for k in ["invest", "grow", "scale", "more budget"]):
        return {"intent": "category", "campaign_name": None, "category": "INVEST"}
    if any(k in lower for k in ["monitor", "wait", "watch"]):
        return {"intent": "category", "campaign_name": None, "category": "MONITOR"}
    if any(k in lower for k in ["overview", "summary", "how is", "how's my", "doing overall", "portfolio"]):
        return {"intent": "overview", "campaign_name": None, "category": None}
    if any(k in lower for k in ["hi", "hello", "hey", "thanks", "thank you"]):
        return {"intent": "greeting", "campaign_name": None, "category": None}
    if any(k in lower for k in ["what should i do", "what to do", "top priority", "most important", "most urgent", "what's next", "whats next"]):
        return {"intent": "general", "campaign_name": None, "category": None}
    return {"intent": "off_topic", "campaign_name": None, "category": None}


def _extract_intent(message: str, campaign_names: list) -> dict:
    if not _client:
        return _keyword_intent(message, campaign_names)

    try:
        prompt = f"""Output ONLY a JSON object, no markdown, no explanation, matching exactly this shape:
{{"intent": "specific_campaign" | "category" | "general" | "overview" | "greeting" | "off_topic", "campaign_name": "<exact name from the list, or null>", "category": "KILL" | "FIX" | "INVEST" | "MONITOR" | null}}

Rules:
- "specific_campaign": user names or clearly refers to one specific campaign from the list below.
- "category": user asks which campaign(s) should be stopped/killed (KILL), fixed/improved (FIX), invested in/scaled/grown (INVEST), or watched/monitored (MONITOR).
- "general": broad "what should I do" / "what's most important" question, no campaign or category named.
- "overview": asks for a summary/overview of overall performance.
- "greeting": hello/hi/thanks with no real question.
- "off_topic": unrelated to campaign decisions.

Campaign names: {campaign_names}
User message: {message}"""

        response = _client.models.generate_content(
            model=MODEL_NAME,
            contents=prompt,
            config={"response_mime_type": "application/json"},
        )
        text = (getattr(response, "text", "") or "").strip()
        match = re.search(r"\{.*\}", text, re.DOTALL)
        data = json.loads(match.group(0) if match else text)
        if data.get("intent") not in ("specific_campaign", "category", "general", "overview", "greeting", "off_topic"):
            raise ValueError(f"Unexpected intent: {data.get('intent')}")
        return data
    except Exception as exc:
        logging.warning("Gemini intent extraction failed, falling back to keyword matching: %s", exc)
        return _keyword_intent(message, campaign_names)


def get_advisor_response(message: str, db: Session) -> str:
    decisions = dashboard_service.get_latest_decisions(db)
    if not decisions:
        return f"{NOT_ENOUGH_EVIDENCE} Upload your marketing data first to get started."

    brief = dashboard_service.build_brief(db)
    cards = brief["decisions"]  # already priority-sorted
    campaign_names = [c["campaign_name"] for c in cards]

    intent = _extract_intent(message, campaign_names)

    if intent["intent"] == "greeting":
        return GREETING_REPLY

    if intent["intent"] == "off_topic":
        return OFF_TOPIC_REPLY

    if intent["intent"] == "overview":
        counts = brief["decision_counts"]
        top = cards[0]
        return (
            "**Portfolio Overview**\n"
            f"🔴 KILL: {counts['KILL']}  🟠 FIX: {counts['FIX']}  🟢 INVEST: {counts['INVEST']}  ⚪ MONITOR: {counts['MONITOR']}\n\n"
            f"Top priority right now:\n\n{_format_card(top)}"
        )

    if intent["intent"] == "specific_campaign" and intent.get("campaign_name"):
        wanted = intent["campaign_name"].lower()
        match = next((c for c in cards if c["campaign_name"].lower() == wanted), None)
        if not match:
            match = next((c for c in cards if wanted in c["campaign_name"].lower()), None)
        if match:
            return _format_card(match)
        return f"{NOT_ENOUGH_EVIDENCE} I couldn't match that to a campaign in your dataset."

    if intent["intent"] == "category" and intent.get("category"):
        matches = [c for c in cards if c["decision"] == intent["category"]]
        if not matches:
            dot = DECISION_DOT.get(intent["category"], "⚪")
            return f"{dot} No campaigns currently fall under {intent['category']}. {NOT_ENOUGH_EVIDENCE}"
        response = _format_card(matches[0])
        if len(matches) > 1:
            others = ", ".join(c["campaign_name"] for c in matches[1:4])
            response += f"\n\n+{len(matches) - 1} more: {others}"
        return response

    # "general" or anything unhandled -> the single highest-priority decision
    return _format_card(cards[0])
