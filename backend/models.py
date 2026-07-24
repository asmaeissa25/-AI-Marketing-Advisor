from datetime import datetime, date as date_type

from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Text,
    JSON,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)
    business_name = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    campaigns = relationship("Campaign", back_populates="user")


class Channel(Base):
    __tablename__ = "channels"

    id = Column(Integer, primary_key=True, index=True)
    key = Column(String, unique=True, nullable=False)  # e.g. "facebook", "csv"
    display_name = Column(String, nullable=False)
    is_live_connector = Column(Boolean, default=False)  # requires OAuth/API creds

    campaigns = relationship("Campaign", back_populates="channel")


class Campaign(Base):
    __tablename__ = "campaigns"
    __table_args__ = (UniqueConstraint("user_id", "channel_id", "name", name="uq_campaign_identity"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    channel_id = Column(Integer, ForeignKey("channels.id"), nullable=False)
    name = Column(String, nullable=False)
    status = Column(String, default="active")
    start_date = Column(Date, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="campaigns")
    channel = relationship("Channel", back_populates="campaigns")
    metrics = relationship("CampaignMetric", back_populates="campaign", cascade="all, delete-orphan")
    kpi_snapshots = relationship("KPISnapshot", back_populates="campaign", cascade="all, delete-orphan")
    decisions = relationship("Decision", back_populates="campaign", cascade="all, delete-orphan")
    creatives = relationship("CampaignCreative", back_populates="campaign", cascade="all, delete-orphan")


class CampaignMetric(Base):
    """Raw daily metrics imported from a channel (CSV/Excel today, live APIs later)."""

    __tablename__ = "campaign_metrics"
    __table_args__ = (UniqueConstraint("campaign_id", "date", name="uq_campaign_metric_date"),)

    id = Column(Integer, primary_key=True, index=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id"), nullable=False)
    date = Column(Date, nullable=False, default=date_type.today)

    reach = Column(Float, default=0)
    impressions = Column(Float, default=0)
    engagement = Column(Float, default=0)
    clicks = Column(Float, default=0)
    leads = Column(Float, default=0)
    conversions = Column(Float, default=0)
    cost = Column(Float, default=0)
    revenue = Column(Float, default=0)

    campaign = relationship("Campaign", back_populates="metrics")


class KPISnapshot(Base):
    """A computed KPI rollup for a campaign at the time a decision was made."""

    __tablename__ = "kpi_snapshots"

    id = Column(Integer, primary_key=True, index=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id"), nullable=False)
    computed_at = Column(DateTime, default=datetime.utcnow)
    period_start = Column(Date, nullable=True)
    period_end = Column(Date, nullable=True)

    roi = Column(Float, nullable=True)
    roas = Column(Float, nullable=True)
    cpl = Column(Float, nullable=True)
    cpa = Column(Float, nullable=True)
    conversion_rate = Column(Float, nullable=True)
    engagement_rate = Column(Float, nullable=True)
    ctr = Column(Float, nullable=True)
    growth_rate = Column(Float, nullable=True)

    total_reach = Column(Float, default=0)
    total_impressions = Column(Float, default=0)
    total_engagement = Column(Float, default=0)
    total_clicks = Column(Float, default=0)
    total_leads = Column(Float, default=0)
    total_conversions = Column(Float, default=0)
    total_cost = Column(Float, default=0)
    total_revenue = Column(Float, default=0)
    days_active = Column(Integer, default=0)

    campaign = relationship("Campaign", back_populates="kpi_snapshots")
    decisions = relationship("Decision", back_populates="kpi_snapshot")


class Decision(Base):
    """Decision History: one row per AI evaluation run for a campaign."""

    __tablename__ = "decisions"

    id = Column(Integer, primary_key=True, index=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id"), nullable=False)
    kpi_snapshot_id = Column(Integer, ForeignKey("kpi_snapshots.id"), nullable=False)

    decision = Column(String, nullable=False)  # KILL | FIX | INVEST | MONITOR
    confidence = Column(Float, nullable=False)
    reason = Column(Text, nullable=False)  # deterministic rule-based explanation
    llm_explanation = Column(Text, nullable=True)  # natural-language version
    triggered_metrics = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    campaign = relationship("Campaign", back_populates="decisions")
    kpi_snapshot = relationship("KPISnapshot", back_populates="decisions")
    recommendations = relationship("Recommendation", back_populates="decision", cascade="all, delete-orphan")


class Recommendation(Base):
    __tablename__ = "recommendations"

    id = Column(Integer, primary_key=True, index=True)
    decision_id = Column(Integer, ForeignKey("decisions.id"), nullable=False)
    action = Column(Text, nullable=False)
    category = Column(String, nullable=False)  # budget | targeting | creative | timing | retargeting | data
    priority = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.utcnow)

    decision = relationship("Decision", back_populates="recommendations")


class PerformanceReport(Base):
    __tablename__ = "performance_reports"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    period_start = Column(Date, nullable=False)
    period_end = Column(Date, nullable=False)
    summary = Column(JSON, nullable=False)
    generated_at = Column(DateTime, default=datetime.utcnow)


class CampaignCreative(Base):
    """A campaign creative asset (image) attached to a campaign -- the second
    data modality alongside numeric metrics. Stored as-is today; see
    multimodal_transformer.py for how this would feed a future vision encoder."""

    __tablename__ = "campaign_creatives"

    id = Column(Integer, primary_key=True, index=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id"), nullable=False)
    filename = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    uploaded_at = Column(DateTime, default=datetime.utcnow)

    campaign = relationship("Campaign", back_populates="creatives")
