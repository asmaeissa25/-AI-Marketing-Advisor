import decision_engine
from decision_engine import KILL, FIX, INVEST, MONITOR
from impact_estimator import estimate_impact
from priority_engine import priority_for
from root_cause_engine import analyze as analyze_root_cause

HEADLINES = {
    KILL: 'Stop "{name}" -- it\'s losing money.',
    FIX: '"{name}" needs a small fix to perform better.',
    INVEST: '"{name}" is working -- put more budget behind it.',
}

# KFIM (Kill / Fix / Invest / Monitor) is the technical name for the decision
# engine -- used in the thesis and the secondary "Technical Evidence" view.
# Business owners see the plain-language equivalent first; see ARCHITECTURE.md.
DISPLAY_LABELS = {
    KILL: "STOP",
    FIX: "IMPROVE",
    INVEST: "GROW",
    MONITOR: "WAIT",
}

METRIC_LABELS = {
    "roi": ("ROI", "pct"),
    "roas": ("ROAS", "x"),
    "ctr": ("CTR", "pct"),
    "cpa": ("CPA", "currency"),
    "cpl": ("CPL", "currency"),
    "conversion_rate": ("Conversion Rate", "pct"),
    "engagement_rate": ("Engagement Rate", "pct"),
    "cost": ("Budget Used", "currency"),
    "revenue": ("Revenue", "currency"),
    "conversions": ("Conversions", "count"),
    "clicks": ("Clicks", "count"),
    "days_active": ("Days Active", "count"),
}


def _monitor_progress(kpis: dict) -> str:
    days_needed = max(decision_engine.MIN_CAMPAIGN_AGE_DAYS - (kpis.get("days_active") or 0), 0)
    clicks_needed = max(decision_engine.MIN_CLICKS_FOR_SIGNAL - (kpis.get("total_clicks") or 0), 0)
    parts = []
    if days_needed > 0:
        parts.append(f"{days_needed} more day{'s' if days_needed != 1 else ''}")
    if clicks_needed > 0:
        parts.append(f"{int(clicks_needed)} more click{'s' if int(clicks_needed) != 1 else ''}")
    return " or ".join(parts) if parts else "a little more activity"


def _headline_for(decision: str, campaign_name: str, kpis: dict) -> str:
    if decision == MONITOR:
        return f'"{campaign_name}": Too Early to Decide -- needs {_monitor_progress(kpis)} before a reliable recommendation.'
    template = HEADLINES.get(decision, '"{name}" needs a look.')
    return template.format(name=campaign_name)


PROBLEM_BULLETS = {
    ("roi", "below_negative"): "ROI is negative",
    ("roi", "below"): "ROI is too low",
    ("roi", "above"): "ROI is strong",
    ("cost", "above"): "Budget is being spent fast",
    ("conversions", "below_zero"): "No conversions yet",
    ("conversions", "below"): "Very few conversions",
    ("conversion_rate", "below"): "Few visitors become customers",
    ("conversion_rate", "above"): "Strong conversion rate",
    ("ctr", "below"): "Few people click your ad",
    ("roas", "above"): "Strong return on ad spend",
    ("engagement_rate", "below"): "People aren't engaging with this ad",
    ("days_active", "below"): "Not enough time has passed",
    ("clicks", "below"): "Not enough clicks yet",
}

BUSINESS_IMPACT_PHRASE = {
    KILL: "Money is being lost.",
    INVEST: "Revenue could grow significantly.",
    FIX: "Performance could improve with the right fix.",
    MONITOR: "Not enough evidence yet to act.",
}


def _problem_bullets(triggered_metrics: list) -> list:
    bullets = []
    for tm in triggered_metrics or []:
        key, comparison, value = tm.get("metric"), tm.get("comparison"), tm.get("value")
        label = None
        if key == "roi" and comparison == "below":
            label = PROBLEM_BULLETS[("roi", "below_negative")] if (value or 0) < 0 else PROBLEM_BULLETS[("roi", "below")]
        elif key == "conversions" and comparison == "below":
            label = PROBLEM_BULLETS[("conversions", "below_zero")] if (value or 0) == 0 else PROBLEM_BULLETS[("conversions", "below")]
        else:
            label = PROBLEM_BULLETS.get((key, comparison))
        if label and label not in bullets:
            bullets.append(label)
    return bullets[:3]


def _format_evidence(triggered_metrics: list) -> list:
    evidence = []
    for tm in triggered_metrics or []:
        key = tm.get("metric")
        label, fmt = METRIC_LABELS.get(key, (str(key).replace("_", " ").title(), "raw"))
        evidence.append(
            {
                "metric": label,
                "value": tm.get("value"),
                "format": fmt,
                "comparison": tm.get("comparison"),
                "threshold": tm.get("threshold"),
            }
        )
    return evidence


def serialize_decision(decision) -> dict:
    kpi = decision.kpi_snapshot
    campaign = decision.campaign

    kpis = {
        "roi": kpi.roi,
        "roas": kpi.roas,
        "cpl": kpi.cpl,
        "cpa": kpi.cpa,
        "conversion_rate": kpi.conversion_rate,
        "engagement_rate": kpi.engagement_rate,
        "ctr": kpi.ctr,
        "growth_rate": kpi.growth_rate,
        "total_cost": kpi.total_cost,
        "total_revenue": kpi.total_revenue,
        "total_clicks": kpi.total_clicks,
        "total_impressions": kpi.total_impressions,
        "total_reach": kpi.total_reach,
        "total_engagement": kpi.total_engagement,
        "total_leads": kpi.total_leads,
        "total_conversions": kpi.total_conversions,
        "days_active": kpi.days_active,
        "period_start": kpi.period_start.isoformat() if kpi.period_start else None,
        "period_end": kpi.period_end.isoformat() if kpi.period_end else None,
    }

    recommendations = [
        {"action": r.action, "category": r.category, "priority": r.priority}
        for r in sorted(decision.recommendations, key=lambda r: r.priority)
    ]

    impact = estimate_impact(decision.decision, kpis)

    return {
        "id": decision.id,
        "campaign_id": campaign.id,
        "campaign_name": campaign.name,
        "campaign_status": campaign.status,
        "channel": campaign.channel.key,
        "channel_display_name": campaign.channel.display_name,
        "decision": decision.decision,
        "display_decision": DISPLAY_LABELS.get(decision.decision, decision.decision),
        "priority": priority_for(decision.decision, impact),
        "confidence": decision.confidence,
        "reason": decision.reason,
        "explanation": decision.llm_explanation or decision.reason,
        "headline": _headline_for(decision.decision, campaign.name, kpis),
        "root_cause": analyze_root_cause(decision.decision, kpis),
        "problem_bullets": _problem_bullets(decision.triggered_metrics),
        "business_impact_phrase": BUSINESS_IMPACT_PHRASE.get(decision.decision, ""),
        "top_action": recommendations[0]["action"] if recommendations else None,
        "impact": impact,
        "evidence": _format_evidence(decision.triggered_metrics),
        "triggered_metrics": decision.triggered_metrics,
        "created_at": decision.created_at.isoformat(),
        "kpis": kpis,
        "recommendations": recommendations,
    }
