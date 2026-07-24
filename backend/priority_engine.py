"""Priority ranking for the unified "Today's Decisions" list.

Priority is derived from the decision category and the size of its
estimated business impact -- not a separate model, just a transparent
tie-breaker so a $2,000/month bleed outranks a $50/month one even though
both are KILL.
"""

from decision_engine import KILL, FIX, INVEST, MONITOR

PRIORITY_RANK = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
CRITICAL_LOSS_THRESHOLD = 500.0
HIGH_OPPORTUNITY_THRESHOLD = 500.0


def priority_for(decision: str, impact: dict) -> str:
    value = impact.get("value") or 0

    if decision == KILL:
        return "Critical" if value >= CRITICAL_LOSS_THRESHOLD else "High"
    if decision == INVEST:
        return "High" if value >= HIGH_OPPORTUNITY_THRESHOLD else "Medium"
    if decision == FIX:
        return "Medium"
    return "Low"  # MONITOR


def sort_key(card: dict):
    impact_value = card.get("impact", {}).get("value") or 0
    return (PRIORITY_RANK.get(card.get("priority"), 9), -abs(impact_value))
