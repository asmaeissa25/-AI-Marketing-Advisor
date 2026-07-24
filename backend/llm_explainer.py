"""LLM Recommendation Generator + (real, working) Gemini-vision root cause.

Takes the rule engine's structured output (decision, KPIs, deterministic
reason, recommended actions) and asks Gemini to phrase it in plain English
for a non-technical business owner. If the API key is missing or the call
fails for any reason, callers always get back the deterministic rule-based
reason instead -- the system must never be blocked by the LLM being down.

If the campaign has an uploaded creative image, it is attached to the same
Gemini call so the model can comment on it directly. This uses Gemini's
off-the-shelf vision input, not a custom-trained model -- it is a separate,
real, working capability from the conceptual MultimodalDecisionTransformer
in multimodal_transformer.py (which is future work and not implemented).
"""

import logging
import os

from dotenv import load_dotenv
from google import genai

load_dotenv()

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
MODEL_NAME = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")

_client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None

PLAIN_LANGUAGE_RULES = """Write for a small-business owner with zero marketing or data background:
- No jargon and no unexplained acronyms (don't say "ROAS" or "CPA" -- say "money back per dollar spent" or "cost per sale").
- Prefer concrete numbers in dollars, percentages, or counts over abstract statistics.
- Keep it short: 2-3 sentences, confident and friendly, like a consultant talking to a client, not a report."""


def generate_explanation(
    campaign_name: str,
    decision: str,
    kpis: dict,
    reason: str,
    recommendations: list,
    image_path: str = None,
) -> str:
    if not _client:
        return reason

    try:
        action_lines = "\n".join(f"- {r['action']}" for r in recommendations)
        prompt = f"""You are a marketing performance advisor speaking to a small-business owner with no data background.

Campaign: {campaign_name}
Decision: {decision}
Key metrics: ROI={kpis.get('roi')}, ROAS={kpis.get('roas')}, CPL={kpis.get('cpl')}, CPA={kpis.get('cpa')}, Conversion Rate={kpis.get('conversion_rate')}, Engagement Rate={kpis.get('engagement_rate')}, CTR={kpis.get('ctr')}, Growth Rate={kpis.get('growth_rate')}
Rule-based reason: {reason}
Recommended actions:
{action_lines}

{PLAIN_LANGUAGE_RULES}
Do not invent numbers beyond what's given. No markdown."""

        contents = [prompt]
        if image_path and os.path.exists(image_path):
            try:
                from PIL import Image

                contents.append(Image.open(image_path))
                contents.append(
                    "An image of this campaign's ad creative is attached. If something about it "
                    "(quality, clarity, mismatch with the offer) plausibly relates to the result above, "
                    "mention it in one short sentence. If it looks fine, don't force a comment about it."
                )
            except Exception as img_exc:
                logging.warning("Could not attach creative image to Gemini prompt: %s", img_exc)

        response = _client.models.generate_content(model=MODEL_NAME, contents=contents)
        text = (getattr(response, "text", "") or "").strip()
        return text if text else reason
    except Exception as exc:
        logging.warning("Gemini explanation failed, falling back to rule-based reason: %s", exc)
        return reason
