"""Executive Dashboard aggregation: health score, best/worst campaign,
active recommendations and a portfolio-wide KPI summary, built from each
campaign's most recent decision."""

from collections import Counter

from sqlalchemy import func
from sqlalchemy.orm import Session

from decision_engine import KILL, INVEST
from models import Decision
from priority_engine import sort_key as priority_sort_key
from serializers import serialize_decision

DECISION_BASE_SCORE = {"INVEST": 85, "MONITOR": 60, "FIX": 45, "KILL": 15}
ATTENTION_ORDER = {"KILL": 0, "FIX": 1, "INVEST": 2, "MONITOR": 3}


def get_latest_decisions(db: Session) -> list:
    subq = (
        db.query(Decision.campaign_id, func.max(Decision.id).label("max_id"))
        .group_by(Decision.campaign_id)
        .subquery()
    )
    return db.query(Decision).join(subq, Decision.id == subq.c.max_id).all()


def _score_for(decision: Decision) -> float:
    base = DECISION_BASE_SCORE.get(decision.decision, 50)
    adjustment = (decision.confidence - 0.5) * 30
    return max(0, min(100, base + adjustment))


def build_summary(db: Session) -> dict:
    decisions = get_latest_decisions(db)

    if not decisions:
        return {
            "health_score": None,
            "best_campaign": None,
            "worst_campaign": None,
            "decision_counts": {"KILL": 0, "FIX": 0, "INVEST": 0, "MONITOR": 0},
            "active_recommendations": [],
            "kpi_summary": None,
            "total_campaigns": 0,
        }

    health_score = round(sum(_score_for(d) for d in decisions) / len(decisions))

    with_roi = [d for d in decisions if d.kpi_snapshot.roi is not None]
    best = max(with_roi, key=lambda d: d.kpi_snapshot.roi) if with_roi else None
    worst = min(with_roi, key=lambda d: d.kpi_snapshot.roi) if with_roi else None

    decision_counts = Counter(d.decision for d in decisions)

    active_recommendations = []
    for d in sorted(decisions, key=lambda d: ATTENTION_ORDER.get(d.decision, 9)):
        top_rec = min(d.recommendations, key=lambda r: r.priority, default=None)
        if top_rec:
            active_recommendations.append(
                {
                    "campaign_id": d.campaign_id,
                    "campaign_name": d.campaign.name,
                    "decision": d.decision,
                    "action": top_rec.action,
                }
            )
    active_recommendations = active_recommendations[:8]

    totals = {
        "cost": sum(d.kpi_snapshot.total_cost or 0 for d in decisions),
        "revenue": sum(d.kpi_snapshot.total_revenue or 0 for d in decisions),
        "clicks": sum(d.kpi_snapshot.total_clicks or 0 for d in decisions),
        "impressions": sum(d.kpi_snapshot.total_impressions or 0 for d in decisions),
        "leads": sum(d.kpi_snapshot.total_leads or 0 for d in decisions),
        "conversions": sum(d.kpi_snapshot.total_conversions or 0 for d in decisions),
    }
    overall_roi = ((totals["revenue"] - totals["cost"]) / totals["cost"] * 100) if totals["cost"] else None
    overall_conversion_rate = (totals["conversions"] / totals["clicks"] * 100) if totals["clicks"] else None

    def _campaign_brief(d):
        return {
            "campaign_id": d.campaign_id,
            "campaign_name": d.campaign.name,
            "decision": d.decision,
            "roi": d.kpi_snapshot.roi,
        }

    return {
        "health_score": health_score,
        "best_campaign": _campaign_brief(best) if best else None,
        "worst_campaign": _campaign_brief(worst) if worst else None,
        "decision_counts": {
            "KILL": decision_counts.get("KILL", 0),
            "FIX": decision_counts.get("FIX", 0),
            "INVEST": decision_counts.get("INVEST", 0),
            "MONITOR": decision_counts.get("MONITOR", 0),
        },
        "active_recommendations": active_recommendations,
        "kpi_summary": {
            "total_cost": totals["cost"],
            "total_revenue": totals["revenue"],
            "total_clicks": totals["clicks"],
            "total_impressions": totals["impressions"],
            "total_leads": totals["leads"],
            "total_conversions": totals["conversions"],
            "overall_roi": overall_roi,
            "overall_conversion_rate": overall_conversion_rate,
        },
        "total_campaigns": len(decisions),
    }


def _estimated_monthly_improvement(cards: list) -> float:
    total = 0.0
    for card in cards:
        impact = card["impact"]
        if impact["type"] in ("savings", "revenue_lift"):
            total += impact.get("value") or 0
        elif impact["type"] == "lead_increase":
            total += impact.get("secondary_value") or 0
    return round(total, 2)


def _executive_summary(total_campaigns: int, counts: dict, improvement: float) -> str:
    plural = "s" if total_campaigns != 1 else ""
    sentence = f"Your dataset contains {total_campaigns} campaign{plural}. AI analyzed all campaigns."

    results = []
    if counts.get("KILL"):
        n = counts["KILL"]
        results.append(f"{n} campaign{'s' if n != 1 else ''} should be stopped")
    if counts.get("FIX"):
        n = counts["FIX"]
        results.append(f"{n} need{'s' if n == 1 else ''} optimization")
    if counts.get("INVEST"):
        n = counts["INVEST"]
        results.append(f"{n} deserve{'s' if n == 1 else ''} more investment")
    if counts.get("MONITOR"):
        n = counts["MONITOR"]
        results.append(f"{n} need{'s' if n == 1 else ''} more data before a decision")

    results_text = "; ".join(results) if results else "no urgent concerns right now"
    improvement_text = (
        f" If today's recommendations are applied, your estimated monthly business improvement is +${improvement:,.0f}."
        if improvement > 0
        else ""
    )
    return f"{sentence} Results: {results_text}.{improvement_text}"


def _attach_budget_transfer(cards: list) -> None:
    invest_cards = [c for c in cards if c["decision"] == INVEST]
    if not invest_cards:
        return

    best_roi = max(invest_cards, key=lambda c: c["kpis"]["roi"] if c["kpis"]["roi"] is not None else float("-inf"))
    cpa_candidates = [c for c in invest_cards if c["kpis"]["cpa"] is not None]
    lowest_cpa = min(cpa_candidates, key=lambda c: c["kpis"]["cpa"]) if cpa_candidates else None

    for card in cards:
        if card["decision"] != KILL:
            continue
        reasons = [f"the highest ROI ({best_roi['kpis']['roi']:.1f}%) among your growing campaigns"]
        if lowest_cpa and lowest_cpa["campaign_id"] == best_roi["campaign_id"]:
            reasons.append(f"the lowest acquisition cost (${lowest_cpa['kpis']['cpa']:.2f} per conversion)")
        card["budget_transfer"] = {
            "target_campaign_id": best_roi["campaign_id"],
            "target_campaign_name": best_roi["campaign_name"],
            "suggestion": (
                f'Pause "{card["campaign_name"]}" and move 20% of its budget to '
                f'"{best_roi["campaign_name"]}" because it has {" and ".join(reasons)}.'
            ),
        }


def build_history(db: Session) -> dict:
    """Answers 'did my business improve?' honestly: each campaign's real
    decision timeline (every re-analysis is a new row -- see models.py), not
    a fabricated trend chart. A campaign only gets an Improved/Declined
    verdict once it has been re-analyzed at least once."""

    campaigns = (
        db.query(Decision.campaign_id)
        .distinct()
        .all()
    )
    campaign_ids = [c.campaign_id for c in campaigns]

    timelines = []
    for campaign_id in campaign_ids:
        decisions = (
            db.query(Decision)
            .filter_by(campaign_id=campaign_id)
            .order_by(Decision.id.asc())
            .all()
        )
        if not decisions:
            continue

        events = [
            {
                "decision": d.decision,
                "confidence": d.confidence,
                "date": d.created_at.isoformat(),
            }
            for d in decisions
        ]

        if len(decisions) >= 2:
            first_score = DECISION_BASE_SCORE.get(decisions[0].decision, 50)
            last_score = DECISION_BASE_SCORE.get(decisions[-1].decision, 50)
            if last_score > first_score:
                trend = "Improved"
            elif last_score < first_score:
                trend = "Declined"
            else:
                trend = "Stable"
        else:
            trend = "Not enough history yet"

        timelines.append(
            {
                "campaign_id": campaign_id,
                "campaign_name": decisions[-1].campaign.name,
                "channel_display_name": decisions[-1].campaign.channel.display_name,
                "current_decision": decisions[-1].decision,
                "trend": trend,
                "events": events,
            }
        )

    return {"campaigns": timelines, "total_campaigns": len(timelines)}


def build_brief(db: Session) -> dict:
    """The Daily AI Business Brief: an executive summary and a single,
    priority-ordered list of decisions -- the business advice the user sees
    first, before any technical KFIM detail."""

    decisions = get_latest_decisions(db)
    if not decisions:
        return {
            "executive_summary": "No dataset uploaded yet. Import your marketing data to get your first business report.",
            "estimated_monthly_improvement": 0,
            "decisions": [],
            "action_plan": [],
            "total_campaigns": 0,
            "decision_counts": {"KILL": 0, "FIX": 0, "INVEST": 0, "MONITOR": 0},
        }

    cards = [serialize_decision(d) for d in decisions]
    _attach_budget_transfer(cards)
    cards.sort(key=priority_sort_key)

    counts = dict(Counter(c["decision"] for c in cards))
    improvement = _estimated_monthly_improvement(cards)

    action_plan = [
        {
            "campaign_id": card["campaign_id"],
            "campaign_name": card["campaign_name"],
            "decision": card["decision"],
            "action": card.get("budget_transfer", {}).get("suggestion") or card["top_action"],
            "impact": card["impact"],
        }
        for card in cards
        if card["top_action"]
    ][:10]

    return {
        "executive_summary": _executive_summary(len(decisions), counts, improvement),
        "estimated_monthly_improvement": improvement,
        "decisions": cards,
        "action_plan": action_plan,
        "total_campaigns": len(decisions),
        "decision_counts": {
            "KILL": counts.get("KILL", 0),
            "FIX": counts.get("FIX", 0),
            "INVEST": counts.get("INVEST", 0),
            "MONITOR": counts.get("MONITOR", 0),
        },
    }
