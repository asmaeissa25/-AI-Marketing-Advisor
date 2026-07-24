"""Orchestrates: raw metrics -> KPI engine -> decision engine -> recommendation
engine -> LLM explanation -> persistence. This is the "Data -> Analytics ->
AI Recommendation -> Decision -> Action" pipeline the whole system is built
around.
"""

from sqlalchemy.orm import Session

import csv_import
import decision_engine
import kpi_engine
import llm_explainer
import recommendation_engine
from models import Campaign, CampaignCreative, CampaignMetric, Channel, Decision, KPISnapshot, Recommendation, User

DEFAULT_USER_EMAIL = "owner@workspace.local"
LIVE_CONNECTOR_KEYS = {"facebook", "instagram", "tiktok", "google_ads", "google_analytics"}


def get_or_create_default_user(db: Session) -> User:
    """Single-tenant placeholder until multi-user auth exists. Not seeded/sample
    data -- created on first real upload, holds no data of its own."""
    user = db.query(User).filter_by(email=DEFAULT_USER_EMAIL).first()
    if user is None:
        user = User(name="Workspace Owner", email=DEFAULT_USER_EMAIL, business_name=None)
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def get_or_create_channel(db: Session, key: str) -> Channel:
    channel = db.query(Channel).filter_by(key=key).first()
    if channel is None:
        channel = Channel(
            key=key,
            display_name=key.replace("_", " ").title(),
            is_live_connector=key in LIVE_CONNECTOR_KEYS,
        )
        db.add(channel)
        db.commit()
        db.refresh(channel)
    return channel


def get_or_create_campaign(db: Session, user: User, channel: Channel, name: str) -> Campaign:
    campaign = (
        db.query(Campaign)
        .filter_by(user_id=user.id, channel_id=channel.id, name=name)
        .first()
    )
    if campaign is None:
        campaign = Campaign(user_id=user.id, channel_id=channel.id, name=name, status="active")
        db.add(campaign)
        db.commit()
        db.refresh(campaign)
    return campaign


def run_pipeline_for_campaign(db: Session, campaign: Campaign) -> Decision:
    rows = (
        db.query(CampaignMetric)
        .filter_by(campaign_id=campaign.id)
        .order_by(CampaignMetric.date)
        .all()
    )

    if rows and campaign.start_date is None:
        campaign.start_date = rows[0].date
        db.add(campaign)

    kpis = kpi_engine.calculate_kpis(rows)
    days_active = kpis["days_active"] or 1

    classification = decision_engine.classify(kpis, days_active)
    recs = recommendation_engine.generate(classification["decision"], kpis, campaign.channel.key)

    latest_creative = (
        db.query(CampaignCreative)
        .filter_by(campaign_id=campaign.id)
        .order_by(CampaignCreative.uploaded_at.desc())
        .first()
    )
    explanation = llm_explainer.generate_explanation(
        campaign.name,
        classification["decision"],
        kpis,
        classification["reason"],
        recs,
        image_path=latest_creative.file_path if latest_creative else None,
    )

    kpi_snapshot = KPISnapshot(
        campaign_id=campaign.id,
        period_start=kpis["period_start"],
        period_end=kpis["period_end"],
        roi=kpis["roi"],
        roas=kpis["roas"],
        cpl=kpis["cpl"],
        cpa=kpis["cpa"],
        conversion_rate=kpis["conversion_rate"],
        engagement_rate=kpis["engagement_rate"],
        ctr=kpis["ctr"],
        growth_rate=kpis["growth_rate"],
        total_reach=kpis["total_reach"],
        total_impressions=kpis["total_impressions"],
        total_engagement=kpis["total_engagement"],
        total_clicks=kpis["total_clicks"],
        total_leads=kpis["total_leads"],
        total_conversions=kpis["total_conversions"],
        total_cost=kpis["total_cost"],
        total_revenue=kpis["total_revenue"],
        days_active=days_active,
    )
    db.add(kpi_snapshot)
    db.flush()

    decision = Decision(
        campaign_id=campaign.id,
        kpi_snapshot_id=kpi_snapshot.id,
        decision=classification["decision"],
        confidence=classification["confidence"],
        reason=classification["reason"],
        llm_explanation=explanation,
        triggered_metrics=classification["triggered_metrics"],
    )
    db.add(decision)
    db.flush()

    for rec in recs:
        db.add(
            Recommendation(
                decision_id=decision.id,
                action=rec["action"],
                category=rec["category"],
                priority=rec["priority"],
            )
        )

    db.commit()
    db.refresh(decision)
    return decision


def ingest_file(db: Session, file_path: str) -> list:
    parsed_rows = csv_import.parse_marketing_file(file_path)

    grouped = {}
    for row in parsed_rows:
        key = (row["campaign_name"], row["channel"], row["date"])
        if key not in grouped:
            grouped[key] = dict(row)
        else:
            for field in ("reach", "impressions", "engagement", "clicks", "leads", "conversions", "cost", "revenue"):
                grouped[key][field] += row[field]

    user = get_or_create_default_user(db)
    affected_campaigns = {}

    for (campaign_name, channel_key, metric_date), data in grouped.items():
        channel = get_or_create_channel(db, channel_key)
        campaign = get_or_create_campaign(db, user, channel, campaign_name)

        metric = (
            db.query(CampaignMetric)
            .filter_by(campaign_id=campaign.id, date=metric_date)
            .first()
        )
        if metric is None:
            metric = CampaignMetric(campaign_id=campaign.id, date=metric_date)
            db.add(metric)

        for field in ("reach", "impressions", "engagement", "clicks", "leads", "conversions", "cost", "revenue"):
            setattr(metric, field, data[field])

        affected_campaigns[campaign.id] = campaign

    db.commit()

    return [run_pipeline_for_campaign(db, campaign) for campaign in affected_campaigns.values()]
