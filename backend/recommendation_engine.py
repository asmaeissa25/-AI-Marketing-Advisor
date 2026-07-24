"""Smart Recommendation System.

Turns a decision + its KPIs into a short list of concrete actions a
non-technical business owner can act on immediately.
"""

from decision_engine import KILL, FIX, INVEST, MONITOR
from thresholds import LOW_CTR_THRESHOLD, LOW_ENGAGEMENT_THRESHOLD, LOW_CONVERSION_RATE_THRESHOLD

SOCIAL_CHANNELS = {"facebook", "instagram", "tiktok"}


def generate(decision: str, kpis: dict, channel_key: str = "") -> list:
    ctr = kpis.get("ctr")
    engagement_rate = kpis.get("engagement_rate")
    conversion_rate = kpis.get("conversion_rate")
    growth_rate = kpis.get("growth_rate")

    recs = []

    if decision == KILL:
        recs.append({"action": "Stop the campaign immediately to prevent further budget loss.", "category": "budget", "priority": 1})
        recs.append({"action": "Reallocate the freed-up budget to your INVEST-rated campaigns.", "category": "budget", "priority": 2})
        return recs

    if decision == INVEST:
        recs.append({"action": "Increase the budget by 15-25% to scale this campaign while it's profitable.", "category": "budget", "priority": 1})
        if growth_rate is not None and growth_rate > 0:
            recs.append({"action": "Expand audience targeting to reach more of this high-performing segment.", "category": "targeting", "priority": 2})
        recs.append({"action": "Launch retargeting ads to re-engage users who already showed interest.", "category": "retargeting", "priority": 3})
        return recs

    if decision == MONITOR:
        recs.append({"action": "Keep the campaign running and collect more data before deciding.", "category": "data", "priority": 1})
        recs.append({"action": "Re-evaluate once the campaign has at least a week of activity and 100+ clicks.", "category": "data", "priority": 2})
        return recs

    # FIX -- pick the specific lever based on which metric is weakest
    if ctr is not None and ctr < LOW_CTR_THRESHOLD:
        recs.append({"action": "Improve targeting -- low CTR suggests the audience doesn't match the offer.", "category": "targeting", "priority": 1})
    if engagement_rate is not None and engagement_rate < LOW_ENGAGEMENT_THRESHOLD:
        recs.append({"action": "Refresh the creatives/content -- engagement is below a healthy level.", "category": "creative", "priority": 1})
        if channel_key in SOCIAL_CHANNELS:
            recs.append({"action": "Test posting at different times of day to catch your audience when they're active.", "category": "timing", "priority": 2})
    if conversion_rate is not None and conversion_rate < LOW_CONVERSION_RATE_THRESHOLD and (ctr is None or ctr >= LOW_CTR_THRESHOLD):
        recs.append({"action": "Clicks are healthy but conversions lag -- audit the landing page/checkout funnel.", "category": "targeting", "priority": 1})
        recs.append({"action": "Launch retargeting ads for users who clicked but didn't convert.", "category": "retargeting", "priority": 2})

    if not recs:
        recs.append({"action": "Test new creative and targeting combinations before committing more budget.", "category": "creative", "priority": 1})

    return recs
