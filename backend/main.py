import os
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional

import dashboard_service
import decision_pipeline
from chatbot_agent import get_advisor_response
from database import get_db, init_db
from models import Campaign, CampaignCreative, CampaignMetric, Channel, Decision
from serializers import serialize_decision

UPLOAD_DIR = "uploads/csv"
ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".xls"}

CREATIVE_DIR = "uploads/creatives"
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

# Live platform connectors are future work -- see ARCHITECTURE.md. No OAuth/API
# wiring exists; these endpoints only return a "not implemented" notice.
LIVE_CONNECTOR_PLATFORMS = {
    "facebook": "Facebook Insights",
    "instagram": "Instagram Insights",
    "tiktok": "TikTok Analytics",
    "google-ads": "Google Ads",
    "google-analytics": "Google Analytics",
}

os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(CREATIVE_DIR, exist_ok=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="AI Marketing Decision Engine",
    description="Turns SME marketing data into KILL / FIX / INVEST / MONITOR decisions with explanations.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")


class ChatMessage(BaseModel):
    message: str


class CampaignUpdate(BaseModel):
    name: Optional[str] = None
    status: Optional[str] = None


ALLOWED_CAMPAIGN_STATUSES = {"active", "paused", "archived"}


@app.get("/")
def read_root():
    return {"message": "AI Marketing Decision Engine API"}


# =======================================================
# 📁 DATA COLLECTION: CSV / Excel import
# =======================================================
@app.post("/campaigns/import")
async def import_campaign_file(file: UploadFile = File(...), db: Session = Depends(get_db)):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type '{ext}'. Upload a .csv, .xlsx or .xls file.")

    saved_name = f"{datetime.now():%Y%m%d%H%M%S}_{file.filename}"
    saved_path = os.path.join(UPLOAD_DIR, saved_name)
    with open(saved_path, "wb") as buffer:
        buffer.write(await file.read())

    try:
        decisions = decision_pipeline.ingest_file(db, saved_path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        "status": "success",
        "message": f"Imported and analyzed {len(decisions)} campaign(s) from {file.filename}.",
        "campaigns": [serialize_decision(d) for d in decisions],
    }


# =======================================================
# 📊 CAMPAIGNS
# =======================================================
@app.get("/campaigns")
def list_campaigns(db: Session = Depends(get_db)):
    decisions = dashboard_service.get_latest_decisions(db)
    decisions.sort(key=lambda d: (dashboard_service.ATTENTION_ORDER.get(d.decision, 9), -d.confidence))
    return {"status": "success", "data": [serialize_decision(d) for d in decisions]}


@app.get("/campaigns/{campaign_id}")
def get_campaign_detail(campaign_id: int, db: Session = Depends(get_db)):
    campaign = db.query(Campaign).filter_by(id=campaign_id).first()
    if campaign is None:
        raise HTTPException(status_code=404, detail="Campaign not found.")

    decisions = (
        db.query(Decision)
        .filter_by(campaign_id=campaign_id)
        .order_by(Decision.id.desc())
        .all()
    )
    if not decisions:
        raise HTTPException(status_code=404, detail="No decisions yet for this campaign.")

    metrics = (
        db.query(CampaignMetric)
        .filter_by(campaign_id=campaign_id)
        .order_by(CampaignMetric.date)
        .all()
    )

    creatives = (
        db.query(CampaignCreative)
        .filter_by(campaign_id=campaign_id)
        .order_by(CampaignCreative.uploaded_at.desc())
        .all()
    )

    return {
        "status": "success",
        "campaign": serialize_decision(decisions[0]),
        "decision_history": [serialize_decision(d) for d in decisions],
        "metric_history": [
            {
                "date": m.date.isoformat(),
                "reach": m.reach,
                "impressions": m.impressions,
                "engagement": m.engagement,
                "clicks": m.clicks,
                "leads": m.leads,
                "conversions": m.conversions,
                "cost": m.cost,
                "revenue": m.revenue,
            }
            for m in metrics
        ],
        "creatives": [_serialize_creative(c) for c in creatives],
    }


# =======================================================
# 🖼️ MULTIMODAL DATA: campaign creative images
# Stored and served today; see multimodal_transformer.py for how this
# modality would feed a future vision encoder. No image analysis happens yet.
# =======================================================
def _serialize_creative(creative: CampaignCreative) -> dict:
    return {
        "id": creative.id,
        "campaign_id": creative.campaign_id,
        "filename": creative.filename,
        "url": f"/{creative.file_path}",
        "uploaded_at": creative.uploaded_at.isoformat(),
    }


@app.post("/campaigns/{campaign_id}/creatives")
async def upload_campaign_creative(campaign_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    campaign = db.query(Campaign).filter_by(id=campaign_id).first()
    if campaign is None:
        raise HTTPException(status_code=404, detail="Campaign not found.")

    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported image type '{ext}'. Upload a .jpg, .png or .webp file.")

    campaign_dir = os.path.join(CREATIVE_DIR, str(campaign_id))
    os.makedirs(campaign_dir, exist_ok=True)
    saved_name = f"{datetime.now():%Y%m%d%H%M%S}_{file.filename}"
    saved_path = os.path.join(campaign_dir, saved_name)
    with open(saved_path, "wb") as buffer:
        buffer.write(await file.read())

    creative = CampaignCreative(
        campaign_id=campaign_id,
        filename=file.filename,
        file_path=saved_path.replace("\\", "/"),
    )
    db.add(creative)
    db.commit()
    db.refresh(creative)

    return {"status": "success", "data": _serialize_creative(creative)}


@app.get("/campaigns/{campaign_id}/creatives")
def list_campaign_creatives(campaign_id: int, db: Session = Depends(get_db)):
    campaign = db.query(Campaign).filter_by(id=campaign_id).first()
    if campaign is None:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    creatives = (
        db.query(CampaignCreative)
        .filter_by(campaign_id=campaign_id)
        .order_by(CampaignCreative.uploaded_at.desc())
        .all()
    )
    return {"status": "success", "data": [_serialize_creative(c) for c in creatives]}


@app.post("/campaigns/{campaign_id}/reanalyze")
def reanalyze_campaign(campaign_id: int, db: Session = Depends(get_db)):
    campaign = db.query(Campaign).filter_by(id=campaign_id).first()
    if campaign is None:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    decision = decision_pipeline.run_pipeline_for_campaign(db, campaign)
    return {"status": "success", "data": serialize_decision(decision)}


# =======================================================
# 🕓 DECISION HISTORY
# =======================================================
@app.get("/decisions")
def list_decision_history(limit: int = 100, db: Session = Depends(get_db)):
    decisions = (
        db.query(Decision)
        .order_by(Decision.id.desc())
        .limit(limit)
        .all()
    )
    return {"status": "success", "data": [serialize_decision(d) for d in decisions], "total": len(decisions)}


# =======================================================
# 🧭 EXECUTIVE DASHBOARD (technical KFIM view)
# =======================================================
@app.get("/dashboard/summary")
def dashboard_summary(db: Session = Depends(get_db)):
    return {"status": "success", "data": dashboard_service.build_summary(db)}


# =======================================================
# 🧑‍💼 AI BUSINESS ADVISOR: "What should I do next?"
# Business advice first (STOP/IMPROVE/GROW/WAIT); the technical KFIM
# classification lives inside each card for progressive disclosure.
# =======================================================
@app.get("/advisor/brief")
def advisor_brief(db: Session = Depends(get_db)):
    return {"status": "success", "data": dashboard_service.build_brief(db)}


@app.get("/advisor/history")
def advisor_history(db: Session = Depends(get_db)):
    return {"status": "success", "data": dashboard_service.build_history(db)}


# =======================================================
# ✅ ACTION CARDS: real campaign mutations (no fake implementation --
# pause/archive/rename/duplicate genuinely change the database)
# =======================================================
@app.patch("/campaigns/{campaign_id}")
def update_campaign(campaign_id: int, body: CampaignUpdate, db: Session = Depends(get_db)):
    campaign = db.query(Campaign).filter_by(id=campaign_id).first()
    if campaign is None:
        raise HTTPException(status_code=404, detail="Campaign not found.")

    if body.status is not None:
        if body.status not in ALLOWED_CAMPAIGN_STATUSES:
            raise HTTPException(status_code=400, detail=f"Status must be one of {sorted(ALLOWED_CAMPAIGN_STATUSES)}.")
        campaign.status = body.status
    if body.name is not None and body.name.strip():
        campaign.name = body.name.strip()

    db.add(campaign)
    db.commit()

    latest_decision = (
        db.query(Decision)
        .filter_by(campaign_id=campaign_id)
        .order_by(Decision.id.desc())
        .first()
    )
    return {"status": "success", "data": serialize_decision(latest_decision) if latest_decision else None}


@app.post("/campaigns/{campaign_id}/duplicate")
def duplicate_campaign(campaign_id: int, db: Session = Depends(get_db)):
    original = db.query(Campaign).filter_by(id=campaign_id).first()
    if original is None:
        raise HTTPException(status_code=404, detail="Campaign not found.")

    copy_name = f"{original.name} (Copy)"
    new_campaign = Campaign(
        user_id=original.user_id,
        channel_id=original.channel_id,
        name=copy_name,
        status="active",
    )
    db.add(new_campaign)
    db.commit()
    db.refresh(new_campaign)

    return {
        "status": "success",
        "message": f'Created "{copy_name}" as a fresh campaign. Upload its performance data to start tracking it.',
        "campaign_id": new_campaign.id,
        "campaign_name": new_campaign.name,
    }


# =======================================================
# 🔌 MARKETING CHANNELS (live connectors are stubbed)
# =======================================================
@app.get("/channels")
def list_channels(db: Session = Depends(get_db)):
    channels = db.query(Channel).all()
    return {
        "status": "success",
        "data": [
            {
                "key": c.key,
                "display_name": c.display_name,
                "is_live_connector": c.is_live_connector,
                "campaign_count": len(c.campaigns),
            }
            for c in channels
        ],
    }


@app.post("/integrations/{platform}")
def connect_integration(platform: str):
    label = LIVE_CONNECTOR_PLATFORMS.get(platform, platform)
    if platform not in LIVE_CONNECTOR_PLATFORMS:
        raise HTTPException(status_code=404, detail=f"Unknown platform '{platform}'.")
    return {
        "status": "not_implemented",
        "platform": platform,
        "message": (
            f"Live {label} sync requires OAuth credentials and API approval that aren't configured yet. "
            f"Export your {label} data and upload it via CSV/Excel in the meantime."
        ),
    }


# =======================================================
# 🗣️ CHAT
# =======================================================
@app.post("/chat")
async def chat_with_advisor(chat_msg: ChatMessage, db: Session = Depends(get_db)):
    bot_reply = get_advisor_response(chat_msg.message, db)
    return {"response": bot_reply}
