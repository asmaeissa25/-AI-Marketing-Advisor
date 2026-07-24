"""Rule-Based Decision Engine.

Classifies a campaign into KILL / FIX / INVEST / MONITOR from its KPIs.
Every decision carries a deterministic reason, the specific metrics that
triggered it, and a transparent (non-ML) confidence score -- this is the
explainable core the rest of the system builds on.
"""

from typing import Optional

from thresholds import LOW_CONVERSION_RATE_THRESHOLD

KILL = "KILL"
FIX = "FIX"
INVEST = "INVEST"
MONITOR = "MONITOR"

# --- Thresholds (tunable) ---------------------------------------------
MIN_CAMPAIGN_AGE_DAYS = 7
MIN_CLICKS_FOR_SIGNAL = 100
MIN_COST_FOR_SIGNAL = 20.0

KILL_MIN_COST = 50.0
KILL_ROI_THRESHOLD = -10.0  # %

INVEST_ROI_THRESHOLD = 20.0  # %
# Sourced from thresholds.py so this never silently drifts from the same
# bar used by root_cause_engine.py / recommendation_engine.py / impact_estimator.py.
INVEST_MIN_CONVERSION_RATE = LOW_CONVERSION_RATE_THRESHOLD  # %
INVEST_MIN_ROAS = 2.0


def _clip(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def classify(kpis: dict, days_active: int) -> dict:
    cost = kpis["total_cost"]
    conversions = kpis["total_conversions"]
    clicks = kpis["total_clicks"]
    roi: Optional[float] = kpis["roi"]
    roas: Optional[float] = kpis["roas"]
    conversion_rate: Optional[float] = kpis["conversion_rate"]

    data_completeness = sum(
        [
            min(days_active / MIN_CAMPAIGN_AGE_DAYS, 1.0),
            min(clicks / MIN_CLICKS_FOR_SIGNAL, 1.0) if MIN_CLICKS_FOR_SIGNAL else 1.0,
            min(cost / MIN_COST_FOR_SIGNAL, 1.0) if MIN_COST_FOR_SIGNAL else 1.0,
        ]
    ) / 3

    has_enough_data = (
        days_active >= MIN_CAMPAIGN_AGE_DAYS
        and clicks >= MIN_CLICKS_FOR_SIGNAL
        and cost >= MIN_COST_FOR_SIGNAL
    )

    if not has_enough_data:
        confidence = _clip(0.95 - 0.35 * data_completeness, 0.55, 0.95)
        return {
            "decision": MONITOR,
            "confidence": round(confidence, 2),
            "reason": (
                f"Only {days_active} day(s) of activity and {clicks:.0f} clicks have been "
                f"recorded so far. Not enough evidence for a reliable decision."
            ),
            "triggered_metrics": [
                {"metric": "days_active", "value": days_active, "threshold": MIN_CAMPAIGN_AGE_DAYS, "comparison": "below"},
                {"metric": "clicks", "value": clicks, "threshold": MIN_CLICKS_FOR_SIGNAL, "comparison": "below"},
                {"metric": "cost", "value": cost, "threshold": MIN_COST_FOR_SIGNAL, "comparison": "below"},
            ],
        }

    if cost >= KILL_MIN_COST and (conversions == 0 or (roi is not None and roi <= KILL_ROI_THRESHOLD)):
        confidence = 0.6
        triggered = [{"metric": "cost", "value": cost, "threshold": KILL_MIN_COST, "comparison": "above"}]
        if conversions == 0:
            confidence += 0.15
            triggered.append({"metric": "conversions", "value": conversions, "threshold": 1, "comparison": "below"})
        if roi is not None:
            confidence += _clip(abs(roi - KILL_ROI_THRESHOLD) / 40, 0, 0.25)
            triggered.append({"metric": "roi", "value": roi, "threshold": KILL_ROI_THRESHOLD, "comparison": "below"})
        reason = (
            f"Campaign spent {cost:.0f} and "
            + (
                "produced zero conversions"
                if conversions == 0
                else f"is running at an ROI of {roi:.1f}%"
            )
            + " -- it consumed budget without producing meaningful results."
        )
        return {
            "decision": KILL,
            "confidence": round(_clip(confidence, 0, 0.97), 2),
            "reason": reason,
            "triggered_metrics": triggered,
        }

    if (
        roi is not None
        and roi >= INVEST_ROI_THRESHOLD
        and conversions > 0
        and (
            (conversion_rate is not None and conversion_rate >= INVEST_MIN_CONVERSION_RATE)
            or (roas is not None and roas >= INVEST_MIN_ROAS)
        )
    ):
        confidence = 0.6 + _clip((roi - INVEST_ROI_THRESHOLD) / 60, 0, 0.2)
        triggered = [{"metric": "roi", "value": roi, "threshold": INVEST_ROI_THRESHOLD, "comparison": "above"}]
        if conversion_rate is not None and conversion_rate >= INVEST_MIN_CONVERSION_RATE:
            confidence += 0.1
            triggered.append({"metric": "conversion_rate", "value": conversion_rate, "threshold": INVEST_MIN_CONVERSION_RATE, "comparison": "above"})
        if roas is not None and roas >= INVEST_MIN_ROAS:
            confidence += 0.1
            triggered.append({"metric": "roas", "value": roas, "threshold": INVEST_MIN_ROAS, "comparison": "above"})
        reason = (
            f"Campaign ROI is {roi:.1f}%"
            + (f", conversion rate is {conversion_rate:.1f}%" if conversion_rate is not None else "")
            + (f", and ROAS is {roas:.2f}x" if roas is not None else "")
            + " -- this campaign demonstrates strong profitability."
        )
        return {
            "decision": INVEST,
            "confidence": round(_clip(confidence, 0, 0.97), 2),
            "reason": reason,
            "triggered_metrics": triggered,
        }

    confidence = 0.5 + (0.1 if roi is not None and roi > 0 else 0)
    triggered = []
    if roi is not None:
        triggered.append({"metric": "roi", "value": roi, "threshold": [KILL_ROI_THRESHOLD, INVEST_ROI_THRESHOLD], "comparison": "between"})
    if conversion_rate is not None:
        triggered.append({"metric": "conversion_rate", "value": conversion_rate, "threshold": INVEST_MIN_CONVERSION_RATE, "comparison": "below"})
    reason = (
        f"Performance is mixed: ROI is {roi:.1f}%"
        if roi is not None
        else "Performance is mixed"
    ) + (
        f" and conversion rate is {conversion_rate:.1f}%" if conversion_rate is not None else ""
    ) + " -- indicators suggest improvement potential rather than a clear win or loss."
    return {
        "decision": FIX,
        "confidence": round(_clip(confidence, 0.5, 0.85), 2),
        "reason": reason,
        "triggered_metrics": triggered,
    }
