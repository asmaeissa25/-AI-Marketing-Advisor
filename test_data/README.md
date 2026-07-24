# Test / Evaluation Data

These files are **not** part of the running application -- nothing in
`backend/` or `frontend/` references this folder, and the app still
cold-starts with an empty database. This is a manually-curated, deterministic
dataset for testing and evaluating the decision engine, upload it yourself
via the Upload page (or `POST /campaigns/import`) whenever you want to
exercise the system, and clear it via the DB-truncate command below when
you're done.

## Files

- `marketing_campaigns_test.csv` -- 6 campaigns engineered to hit every
  decision branch (see ground truth table below).
- `marketing_campaigns_test.xlsx` -- the same dataset, to exercise the Excel
  ingestion path.
- `marketing_campaigns_alias_test.csv` -- one campaign using alternate column
  names (`name`, `source`, `day`, `views`, `interactions`, `link_clicks`,
  `purchases`, `amount_spent`, `value`) and no `reach` column at all, to test
  `csv_import.py`'s flexible column matching and graceful handling of missing
  optional fields.

## Ground truth (verified against the live engine)

`Decision` is the technical KFIM value (`decision` field); `Shown As` is the
business-facing label a real user sees first (`display_decision` field) --
see ARCHITECTURE.md's "UX philosophy" section for why there are two.

| Campaign | Channel | Decision | Shown As | ROI | Root Cause | Why |
|---|---|---|---|---|---|---|
| Spring Collection Launch | facebook | **INVEST** | GROW | 400% | Strong Audience Match | ROI, conversion rate (13.3%), and ROAS (5.0x) all well above the invest thresholds |
| Clearance Banner Ads | google_ads | **KILL** | STOP | -100% | No Conversions | $320 spent, zero conversions |
| Loyalty Newsletter Promo | instagram | **FIX** | IMPROVE | 5.6% | Landing Page Problems | Clicks convert at only 1.2% -> generic "test new creative/targeting" fallback |
| Story Ads Daily Deals | instagram | **FIX** | IMPROVE | 10.0% | Weak Creative | Engagement rate (1.0%) below the healthy threshold -> "refresh creatives" + "post at different times" (social channel) |
| Search Ads Generic Keywords | google_ads | **FIX** | IMPROVE | 14.3% | Poor Audience Targeting | Both CTR (0.6%) and engagement rate (0.75%) below threshold -> two recommendations fire together |
| New Store Opening TikTok Teaser | tiktok | **MONITOR** | WAIT | n/a | Insufficient Data | Only 2 days of activity (< 7-day minimum) |
| Alias Mapping Test Campaign (in the alias file) | facebook | **INVEST** | GROW | 460% | Strong Audience Match | Confirms alias columns parse correctly and a missing `reach` column doesn't break the pipeline |

Each of these also gets an `impact` estimate (e.g. Clearance Banner Ads ->
"$1,200/month estimated savings if stopped now") with a `risk_level` and
`opportunity_level` -- see `GET /advisor/brief` for the full shape.

## Resetting to cold-start after testing

After uploading any of these, wipe the database to return to a clean state
(run from `backend/` with the venv active):

```python
from database import SessionLocal
from sqlalchemy import text
db = SessionLocal()
for table in ["recommendations", "decisions", "kpi_snapshots", "campaign_creatives",
              "campaign_metrics", "campaigns", "channels", "users"]:
    db.execute(text(f"TRUNCATE TABLE {table} RESTART IDENTITY CASCADE"))
db.commit()
```

Also delete any copies the import endpoint saved under `backend/uploads/csv/`
and `backend/uploads/creatives/` if you want the repo itself spotless again.
