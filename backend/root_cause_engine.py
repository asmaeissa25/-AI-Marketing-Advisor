"""Root Cause Analysis.

Goes one step past the decision itself to name WHY a campaign is succeeding
or failing, in terms a business owner recognizes -- not "CTR is 0.6%" but
"Poor Audience Targeting". Built from the same thresholds the recommendation
engine uses, so the labels stay consistent with the actions recommended.
"""

from decision_engine import KILL, FIX, INVEST, MONITOR
from thresholds import LOW_CTR_THRESHOLD, LOW_ENGAGEMENT_THRESHOLD, LOW_CONVERSION_RATE_THRESHOLD

HIGH_CPA_MULTIPLE = 1.5  # cpa vs. avg order value -- unique to this module, not duplicated elsewhere


def analyze(decision: str, kpis: dict) -> dict:
    ctr = kpis.get("ctr")
    engagement_rate = kpis.get("engagement_rate")
    conversion_rate = kpis.get("conversion_rate")
    conversions = kpis.get("total_conversions") or 0
    clicks = kpis.get("total_clicks") or 0
    cpa = kpis.get("cpa")
    revenue = kpis.get("total_revenue") or 0

    if decision == MONITOR:
        return {"label": "Insufficient Data", "detail": "Not enough activity yet to tell what's driving performance."}

    if decision == KILL:
        if conversions == 0 and clicks > 0:
            return {"label": "No Conversions", "detail": "People are clicking, but none of them are buying or signing up."}
        if conversions == 0:
            return {"label": "High Acquisition Cost", "detail": "Money is being spent with nothing coming back."}

    if decision == INVEST:
        if conversion_rate is not None and conversion_rate >= LOW_CONVERSION_RATE_THRESHOLD:
            return {"label": "Strong Audience Match", "detail": "The right people are seeing this and following through."}
        return {"label": "Strong Return on Spend", "detail": "Revenue comfortably outpaces cost."}

    # FIX -- pick the most likely single cause, same priority order as the recommendation engine
    if ctr is not None and ctr < LOW_CTR_THRESHOLD:
        return {"label": "Poor Audience Targeting", "detail": "Few of the people seeing this ad are clicking it -- it may be reaching the wrong audience."}

    if engagement_rate is not None and engagement_rate < LOW_ENGAGEMENT_THRESHOLD:
        return {"label": "Weak Creative", "detail": "The ad isn't catching attention -- likes, comments, and shares are low."}

    if (
        conversion_rate is not None
        and conversion_rate < LOW_CONVERSION_RATE_THRESHOLD
        and clicks > 0
        and conversions > 0
    ):
        return {"label": "Landing Page Problems", "detail": "Plenty of people click through, but most leave without buying -- the page or offer after the click may be the issue."}

    if cpa is not None and conversions > 0 and revenue > 0:
        avg_order_value = revenue / conversions
        if avg_order_value > 0 and cpa > avg_order_value * HIGH_CPA_MULTIPLE:
            return {"label": "High Acquisition Cost", "detail": "It costs more to win each customer than that customer is worth."}

    return {"label": "Weak CTA", "detail": "Performance is mixed without one standout cause -- the offer or call-to-action may need sharpening."}
