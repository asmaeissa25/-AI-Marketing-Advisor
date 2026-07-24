"""KPI Calculation Engine.

Turns raw imported metrics (reach, impressions, engagement, clicks, leads,
conversions, cost, revenue) into the business KPIs the decision engine and
dashboard need: ROI, ROAS, CPL, CPA, Conversion Rate, Engagement Rate, CTR
and Growth Rate.
"""

from typing import Iterable, Optional


def _safe_div(numerator: float, denominator: float) -> Optional[float]:
    if not denominator:
        return None
    return numerator / denominator


def calculate_kpis(rows: Iterable) -> dict:
    """rows: CampaignMetric records (or anything exposing the same attributes),
    one per day, for a single campaign."""

    rows = sorted(rows, key=lambda r: r.date)

    totals = {
        "reach": sum(r.reach or 0 for r in rows),
        "impressions": sum(r.impressions or 0 for r in rows),
        "engagement": sum(r.engagement or 0 for r in rows),
        "clicks": sum(r.clicks or 0 for r in rows),
        "leads": sum(r.leads or 0 for r in rows),
        "conversions": sum(r.conversions or 0 for r in rows),
        "cost": sum(r.cost or 0 for r in rows),
        "revenue": sum(r.revenue or 0 for r in rows),
    }

    if not rows:
        return {
            **{f"total_{k}": 0 for k in totals},
            "roi": None,
            "roas": None,
            "cpl": None,
            "cpa": None,
            "conversion_rate": None,
            "engagement_rate": None,
            "ctr": None,
            "growth_rate": None,
            "period_start": None,
            "period_end": None,
            "days_active": 0,
        }

    roi = _safe_div(totals["revenue"] - totals["cost"], totals["cost"])
    roi_pct = roi * 100 if roi is not None else None

    roas = _safe_div(totals["revenue"], totals["cost"])
    cpl = _safe_div(totals["cost"], totals["leads"])
    cpa = _safe_div(totals["cost"], totals["conversions"])

    conversion_rate = _safe_div(totals["conversions"], totals["clicks"])
    conversion_rate_pct = conversion_rate * 100 if conversion_rate is not None else None

    engagement_base = totals["reach"] or totals["impressions"]
    engagement_rate = _safe_div(totals["engagement"], engagement_base)
    engagement_rate_pct = engagement_rate * 100 if engagement_rate is not None else None

    ctr = _safe_div(totals["clicks"], totals["impressions"])
    ctr_pct = ctr * 100 if ctr is not None else None

    growth_rate_pct = None
    distinct_dates = sorted(set(r.date for r in rows))
    if len(distinct_dates) >= 2:
        mid = len(rows) // 2
        first_half, second_half = rows[:mid], rows[mid:]
        if first_half and second_half:
            first_rev = sum(r.revenue or 0 for r in first_half)
            second_rev = sum(r.revenue or 0 for r in second_half)
            if first_rev > 0:
                growth_rate_pct = ((second_rev - first_rev) / first_rev) * 100

    days_active = (distinct_dates[-1] - distinct_dates[0]).days + 1

    return {
        "total_reach": totals["reach"],
        "total_impressions": totals["impressions"],
        "total_engagement": totals["engagement"],
        "total_clicks": totals["clicks"],
        "total_leads": totals["leads"],
        "total_conversions": totals["conversions"],
        "total_cost": totals["cost"],
        "total_revenue": totals["revenue"],
        "roi": roi_pct,
        "roas": roas,
        "cpl": cpl,
        "cpa": cpa,
        "conversion_rate": conversion_rate_pct,
        "engagement_rate": engagement_rate_pct,
        "ctr": ctr_pct,
        "growth_rate": growth_rate_pct,
        "period_start": distinct_dates[0],
        "period_end": distinct_dates[-1],
        "days_active": days_active,
    }
