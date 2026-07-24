"""Business Impact Estimator.

Turns a decision into a concrete, plain-language "what's at stake" number --
estimated savings, potential lead increase, expected revenue lift. These are
transparent, rule-based projections from the campaign's own recent
performance, not a trained forecasting model: every estimate carries a
`basis` string explaining exactly how it was computed so it stays
explainable and auditable rather than a black-box prediction.
"""

from decision_engine import KILL, FIX, INVEST, MONITOR
from thresholds import LOW_CONVERSION_RATE_THRESHOLD

# Modest, explicit assumptions -- documented here so the projection logic is auditable.
INVEST_BUDGET_INCREASE = 0.20  # matches the "increase budget by 15-25%" recommendation
# Sourced from thresholds.py: the same bar used as "healthy" everywhere else
# in the system, used here as the floor for a realistic FIX improvement target.
FIX_TARGET_CONVERSION_RATE_FLOOR = LOW_CONVERSION_RATE_THRESHOLD  # %
FIX_TARGET_CONVERSION_RATE_BUMP = 1.0  # % improvement assumed on top of current rate

# Heuristic, not a trained risk model -- a simple, explainable read of how much
# is at stake and how much upside is plausible, by decision category.
RISK_LEVEL = {KILL: "High", FIX: "Medium", INVEST: "Low", MONITOR: "Low"}
OPPORTUNITY_LEVEL = {KILL: "Low", FIX: "Medium", INVEST: "High", MONITOR: "Unknown"}

# Easy = a single in-app action (pause/budget slider). Medium = real creative/
# targeting/landing-page work outside this system. N/A = no action to take yet.
IMPLEMENTATION_DIFFICULTY = {KILL: "Easy", INVEST: "Easy", FIX: "Medium", MONITOR: "N/A"}

# A time-boxed call to action, not just a severity label -- "what window do I
# have to act in," derived from how fast the decision's cost/opportunity compounds.
URGENCY = {KILL: "Act Today", INVEST: "This Week", FIX: "This Month", MONITOR: "No Rush"}


def _expected_result(impact: dict) -> str:
    value = impact.get("value")
    if impact["type"] == "savings" and value:
        return f"Save approximately ${value:,.0f} every month."
    if impact["type"] == "revenue_lift" and value:
        return f"Gain approximately ${value:,.0f} in extra revenue every month."
    if impact["type"] == "lead_increase" and value:
        return f"Generate about {value:.0f} more leads every month."
    return "Not enough data yet to estimate a result."


def estimate_impact(decision: str, kpis: dict) -> dict:
    impact = _compute_impact(decision, kpis)
    impact["risk_level"] = RISK_LEVEL.get(decision, "Unknown")
    impact["opportunity_level"] = OPPORTUNITY_LEVEL.get(decision, "Unknown")
    impact["implementation_difficulty"] = IMPLEMENTATION_DIFFICULTY.get(decision, "Unknown")
    impact["urgency"] = URGENCY.get(decision, "Unknown")
    impact["expected_result"] = _expected_result(impact)
    return impact


def _compute_impact(decision: str, kpis: dict) -> dict:
    days_active = max(kpis.get("days_active") or 1, 1)
    cost = kpis.get("total_cost") or 0
    revenue = kpis.get("total_revenue") or 0
    daily_cost = cost / days_active
    daily_revenue = revenue / days_active

    if decision == KILL:
        monthly_savings = daily_cost * 30
        return {
            "type": "savings",
            "value": round(monthly_savings, 2),
            "label": "Estimated savings if stopped now",
            "basis": (
                f"Based on the current spend rate of about {daily_cost:.2f}/day, "
                f"stopping this campaign avoids roughly this much wasted spend over the next 30 days."
            ),
        }

    if decision == INVEST:
        projected_monthly_revenue = daily_revenue * 30
        lift = projected_monthly_revenue * INVEST_BUDGET_INCREASE
        return {
            "type": "revenue_lift",
            "value": round(lift, 2),
            "label": "Potential extra revenue per month",
            "basis": (
                f"Assuming similar performance continues, a {int(INVEST_BUDGET_INCREASE * 100)}% budget increase "
                f"could add roughly this much monthly revenue on top of the current pace of about "
                f"{projected_monthly_revenue:.2f}/month."
            ),
        }

    if decision == FIX:
        clicks = kpis.get("total_clicks") or 0
        conversions = kpis.get("total_conversions") or 0
        conversion_rate = kpis.get("conversion_rate") or 0.0
        target_rate = max(conversion_rate + FIX_TARGET_CONVERSION_RATE_BUMP, FIX_TARGET_CONVERSION_RATE_FLOOR)

        if clicks > 0 and conversions > 0:
            avg_order_value = revenue / conversions
            extra_conversions = clicks * (target_rate - conversion_rate) / 100
            extra_revenue = max(extra_conversions, 0) * avg_order_value
            return {
                "type": "lead_increase",
                "value": round(max(extra_conversions, 0), 1),
                "secondary_value": round(extra_revenue, 2),
                "label": "Potential extra leads/sales if the fix works",
                "basis": (
                    f"If the conversion rate improves from {conversion_rate:.1f}% to a modest {target_rate:.1f}%, "
                    f"this campaign's existing traffic could produce about this many extra conversions "
                    f"(~{extra_revenue:.2f} in additional revenue)."
                ),
            }

        return {
            "type": "general",
            "value": None,
            "label": "Impact not yet sizeable",
            "basis": "Improving targeting or creative could lift performance, but there isn't enough conversion history yet to size the impact precisely.",
        }

    # MONITOR
    return {
        "type": "none",
        "value": None,
        "label": "Not enough data yet",
        "basis": "Once this campaign has more activity, an impact estimate will appear here.",
    }
