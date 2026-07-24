# Technical Audit — AI Marketing Advisor / KFIM Decision Framework

Reverse-engineered directly from the source on disk on 2026-06-30. Every claim
below was verified by reading the actual file, not recalled from memory. Where
something could not be verified or does not exist, it is stated explicitly
rather than guessed.

---

## 1. Complete System Overview

The system is a full-stack web application (FastAPI + PostgreSQL backend,
React frontend) that ingests SME marketing campaign data from CSV/Excel,
computes standard marketing KPIs, classifies each campaign into one of four
categories (KILL/FIX/INVEST/MONITOR — the "KFIM" framework) using a fully
deterministic rule engine, and presents the result as a business-language
recommendation with supporting evidence. An LLM (Google Gemini) is used
exclusively to *phrase* the rule engine's output in plain English and to
route free-text chat questions to the right data — it never makes or alters
a decision.

The system is single-tenant (one implicit "workspace owner" user, no
authentication), runs locally via Docker Compose (Postgres + Redis, though
Redis is provisioned and unused — see §4), and enforces a strict cold-start
invariant: no seeded, sample, or fabricated data exists anywhere in the live
application path.

## 2. Detailed Architecture

### 2.1 Directory structure (verified, complete)

```
AI advisore/
├── .env                          # GEMINI_API_KEY only
├── docker-compose.yml            # Postgres (port 5433→5432) + Redis (6379, unused)
├── ARCHITECTURE.md               # prior design doc — PARTIALLY STALE, see §5
├── backend/
│   ├── main.py                   # FastAPI app, all HTTP routes
│   ├── database.py                # SQLAlchemy engine/session
│   ├── models.py                  # 8 ORM tables
│   ├── csv_import.py              # CSV/Excel parsing
│   ├── kpi_engine.py               # KPI formulas
│   ├── decision_engine.py          # KFIM rule classifier
│   ├── recommendation_engine.py    # action recommendations
│   ├── root_cause_engine.py        # plain-language cause labels
│   ├── impact_estimator.py         # business impact projections
│   ├── priority_engine.py          # Critical/High/Medium/Low ranking
│   ├── llm_explainer.py            # Gemini text + vision explanation
│   ├── chatbot_agent.py            # chat intent routing + templated answers
│   ├── decision_pipeline.py        # orchestrates the above
│   ├── serializers.py              # ORM → API JSON shaping
│   ├── dashboard_service.py        # aggregation: summary/brief/history
│   ├── multimodal_transformer.py   # NotImplementedError placeholder only
│   └── requirements.txt            # see §4 for dead dependencies
└── frontend/src/
    ├── App.jsx                     # routing + nav (4 routes)
    ├── pages/Advisor.jsx            # home page (470 lines)
    ├── pages/History.jsx            # decision-timeline page (97 lines)
    ├── pages/Performance.jsx        # technical KPI view (667 lines)
    ├── pages/Visualisations.jsx     # charts (262 lines)
    ├── components/AdvisorChat.jsx   # floating chat widget (287 lines)
    └── index.css                    # design tokens + global styles
```

No automated test suite exists (no `test_*.py`, no `pytest`, no
`conftest.py` anywhere). No screenshot or diagram image files exist outside
generic frontend UI assets (favicon, a hero image, default Vite/React logos).
The only "diagrams" in the project are two Mermaid flowcharts embedded as
text inside `ARCHITECTURE.md`.

### 2.2 Data flow (verified against actual code, not the diagram in ARCHITECTURE.md)

```
CSV/Excel upload
  → csv_import.parse_marketing_file()        [pandas, flexible column aliasing]
  → decision_pipeline.ingest_file()           [group rows by campaign+channel+date]
  → decision_pipeline.run_pipeline_for_campaign()  [per affected campaign]
      → kpi_engine.calculate_kpis()
      → decision_engine.classify()
      → recommendation_engine.generate()
      → llm_explainer.generate_explanation()   [Gemini text, + vision if a creative exists]
      → persist KPISnapshot + Decision + Recommendation rows
  → API layer (main.py) exposes via serializers.serialize_decision()
      which additionally calls, per decision, at serialization time (not stored):
        impact_estimator.estimate_impact()
        priority_engine.priority_for()
        root_cause_engine.analyze()
  → dashboard_service.build_brief() / build_summary() / build_history()
      aggregate across all campaigns' latest (or full) decisions
  → frontend pages fetch these JSON endpoints and render
```

Key architectural fact: **root cause, impact, and priority are computed live
at every API read, not stored in the database.** Only `decision`,
`confidence`, `reason`, `llm_explanation`, and `triggered_metrics` are
persisted on the `Decision` row. This is a real design choice worth stating
explicitly in your methodology — it means changing a threshold in
`impact_estimator.py` retroactively changes the impact shown for old
decisions (since it's recomputed from stored KPIs on every read), while
changing a threshold in `decision_engine.py` does **not** retroactively
reclassify old decisions (the classification itself is frozen at the time
it was made, by design, since `decisions` is meant to be a historical log).

### 2.3 Module-by-module documentation

#### `database.py`
- **Purpose**: SQLAlchemy engine/session bootstrap.
- **How it works**: reads `DATABASE_URL` from environment (via `.env`),
  defaults to `postgresql+psycopg2://myuser:mypassword@localhost:5433/ai_advisor`.
  Exposes `get_db()` (FastAPI dependency, yields a session, closes it after)
  and `init_db()` (imports `models` to register all tables on `Base`, then
  `Base.metadata.create_all`).
- **Inputs**: environment variable. **Outputs**: SQLAlchemy `engine`,
  `SessionLocal`, `Base`.
- **Implementation decision**: `create_all`, not Alembic migrations — despite
  `alembic` being listed in `requirements.txt`, there is no `alembic.ini` or
  `migrations/` folder anywhere in the project. Schema changes happen by
  editing `models.py` and recreating tables; there is no migration history.

#### `models.py`
8 tables, all verified against actual `Column` definitions:

| Table | Key columns | Notes |
|---|---|---|
| `users` | id, name, email (unique), business_name | single workspace-owner row in practice |
| `channels` | id, key (unique), display_name, is_live_connector (bool) | `is_live_connector=True` for facebook/instagram/tiktok/google_ads/google_analytics; `False` for anything else (e.g. `csv`) |
| `campaigns` | id, user_id, channel_id, name, status, start_date | unique on (user_id, channel_id, name); status ∈ {active, paused, archived} |
| `campaign_metrics` | campaign_id, date, reach, impressions, engagement, clicks, leads, conversions, cost, revenue | unique on (campaign_id, date) — one row per campaign per day |
| `kpi_snapshots` | campaign_id, roi, roas, cpl, cpa, conversion_rate, engagement_rate, ctr, growth_rate, 8× total_* columns, days_active | one row created per pipeline run (i.e. per decision) |
| `decisions` | campaign_id, kpi_snapshot_id, decision, confidence, reason, llm_explanation, triggered_metrics (JSON), created_at | **this is the decision history** — every re-analysis inserts a new row, never updates |
| `recommendations` | decision_id, action, category, priority | 1–3 rows per decision |
| `campaign_creatives` | campaign_id, filename, file_path, uploaded_at | real file storage, not analyzed |
| `performance_reports` | user_id, period_start, period_end, summary (JSON) | **defined, never written to or read from anywhere in the codebase** — dead table |

#### `csv_import.py`
- **Purpose**: turn an uploaded CSV/Excel file into normalized row dicts.
- **Algorithm**: `COLUMN_ALIASES` is a dict mapping each canonical field
  (`campaign_name`, `channel`, `date`, `reach`, `impressions`, `engagement`,
  `clicks`, `leads`, `conversions`, `cost`, `revenue`) to a *set* of accepted
  header spellings (e.g. `cost` accepts `{cost, spend, ad_spend, amount_spent}`).
  Headers are normalized (lowercased, spaces/hyphens → underscore) and matched
  against these sets. Required: `campaign_name` and `cost` — anything else
  missing defaults to `0.0` (numeric fields) or sensible defaults (`channel`
  → `"csv"`, `date` → today).
- **Verified edge case handling**: rows with empty/`"nan"` campaign name are
  skipped; if zero valid rows remain, raises `ValueError`.
- **Output**: list of dicts, one per (campaign, date) row in the file.

#### `kpi_engine.py`
- **Purpose**: pure function, raw metric rows → KPI dict.
- **Exact formulas** (all guarded against division by zero via `_safe_div`,
  which returns `None` rather than raising or returning 0/inf):

  | KPI | Formula |
  |---|---|
  | ROI | `(Σrevenue − Σcost) / Σcost × 100` |
  | ROAS | `Σrevenue / Σcost` |
  | CPL | `Σcost / Σleads` |
  | CPA | `Σcost / Σconversions` |
  | Conversion Rate | `Σconversions / Σclicks × 100` |
  | Engagement Rate | `Σengagement / (Σreach or Σimpressions if reach is 0) × 100` |
  | CTR | `Σclicks / Σimpressions × 100` |
  | Growth Rate | see below |

- **Growth Rate algorithm**: rows are sorted by date; if ≥2 distinct dates
  exist, the row list is split at its midpoint by *row count* (not by date —
  this is a real subtlety: with uneven row distribution across dates, the
  "first half" and "second half" are not necessarily equal-length time
  windows). Revenue is summed in each half; growth rate =
  `(second_half_revenue − first_half_revenue) / first_half_revenue × 100`,
  or `None` if the first half had zero revenue.
- **`days_active`**: `(max(date) − min(date)).days + 1` — i.e. inclusive day
  count between the earliest and latest metric row, not a count of distinct
  dates with data (a campaign with metrics only on day 1 and day 10 reports
  `days_active = 10`, even though only 2 days actually have data).

#### `decision_engine.py`
The core KFIM classifier. **Fully documented in §3 below** (thresholds and
logic), since this is almost certainly the centerpiece of your Chapter 4/5.

#### `recommendation_engine.py`
- **Purpose**: decision + KPIs → ordered list of `{action, category, priority}`.
- **Thresholds**: `LOW_CTR_THRESHOLD = 1.0%`, `LOW_ENGAGEMENT_THRESHOLD = 1.5%`,
  `LOW_CONVERSION_RATE_THRESHOLD = 1.0%` (note: this is a *different* constant
  from `root_cause_engine.py`'s `LOW_CONVERSION_RATE_THRESHOLD = 2.0%` —
  **the two modules use different conversion-rate thresholds for what is
  conceptually the same condition**; flagged in §5).
- **Logic**: KILL/INVEST/MONITOR each return a fixed 2–3 action list (with
  one conditional: INVEST only suggests "expand audience targeting" if
  `growth_rate > 0`). FIX is the interesting branch — it checks CTR, then
  engagement rate, then conversion-rate-with-healthy-CTR, appending a
  recommendation for each weak metric found (so a FIX campaign can get
  multiple stacked recommendations); if none of those three conditions fire,
  a generic fallback ("test new creative and targeting combinations") is
  returned. Social-channel-only bonus: if engagement is low AND the channel
  is facebook/instagram/tiktok, an extra "test posting times" recommendation
  is appended.

#### `root_cause_engine.py`
- **Purpose**: decision + KPIs → one `{label, detail}` plain-language cause.
- **Logic order for FIX** (first match wins, checked in this exact sequence):
  1. CTR < 1.0% → "Poor Audience Targeting"
  2. Engagement rate < 1.5% → "Weak Creative"
  3. Conversion rate < 2.0% (with clicks>0 and conversions>0) → "Landing Page Problems"
  4. CPA > 1.5× average order value (revenue/conversions) → "High Acquisition Cost"
  5. Fallback → "Weak CTA"
- **KILL**: "No Conversions" if conversions=0 and clicks>0, else "High
  Acquisition Cost" if conversions=0 with no clicks either.
- **INVEST**: "Strong Audience Match" if conversion rate ≥ 2.0%, else
  "Strong Return on Spend".
- **MONITOR**: always "Insufficient Data".
- This module's thresholds for CTR/engagement match `recommendation_engine.py`
  (1.0%, 1.5%) but its conversion-rate threshold (2.0%) does not match
  `recommendation_engine.py`'s (1.0%) — see §5.

#### `impact_estimator.py`
Heuristic, fully documented in §3. Every number returned carries a `basis`
string stating the exact assumption used.

#### `priority_engine.py`
- **Purpose**: assign `Critical`/`High`/`Medium`/`Low` to sort the unified
  decision list.
- **Algorithm**: KILL → `Critical` if its estimated monthly savings ≥ $500,
  else `High`. INVEST → `High` if estimated revenue lift ≥ $500, else
  `Medium`. FIX → always `Medium`. MONITOR → always `Low`. Sort key is
  `(priority_rank, -|impact_value|)` — i.e. primarily by priority tier, then
  by impact magnitude descending within a tier.
- **Note**: the $500 threshold is a hardcoded constant with no stated
  justification anywhere in the code or docs — a clear candidate for either
  a sensitivity analysis or an explicit "chosen as a round, conservative
  figure for SME budget scales" statement in your methodology.

#### `llm_explainer.py`
- **Purpose**: rephrase the rule engine's `reason` into plain English; if a
  campaign creative image exists, attach it to the same Gemini call.
- **Model**: `gemini-2.5-flash` (via `GEMINI_MODEL` env var, defaulting to
  this). Client: `google-genai` SDK (`google.genai.Client`).
- **Prompt structure** (verified verbatim): states the campaign name,
  decision, all 8 KPI values, the rule-based reason, and the recommended
  actions; instructs the model with `PLAIN_LANGUAGE_RULES` (no jargon, no
  unexplained acronyms, concrete numbers, 2–3 sentences, "do not invent
  numbers beyond what's given," no markdown). If a creative image is
  attached, an additional instruction asks the model to comment on it *only
  if relevant* ("if it looks fine, don't force a comment about it").
- **Fallback behavior**: if `GEMINI_API_KEY` is unset, or the API call
  raises any exception (including, as observed during testing, HTTP 429
  quota-exhaustion — the free tier is **20 requests/day**), the function
  returns the original deterministic `reason` string unchanged. This is a
  hard `try/except Exception` around the entire call — no retry logic, no
  exponential backoff, no queuing.

#### `chatbot_agent.py`
- **Purpose**: answer free-text chat questions using only already-computed
  decision data, in a fixed template.
- **Two-stage design**: (1) `_extract_intent()` — Gemini call with
  `response_mime_type: application/json`, asking it to classify the message
  into one of 6 intents (`specific_campaign`, `category`, `general`,
  `overview`, `greeting`, `off_topic`) and optionally extract a campaign name
  or KFIM category. (2) Deterministic answer construction from the matched
  card's already-computed fields — the LLM never generates the answer text
  beyond intent classification.
- **Fallback**: `_keyword_intent()` — substring/word-overlap matching against
  campaign names and fixed keyword lists per intent, used whenever the Gemini
  call fails or is unavailable. (Verified working via live testing earlier
  in this project's development — two real bugs were found and fixed in this
  fallback: an overly broad "today" keyword and a name-matching direction bug.)
- **Output template** (exact, verified): `{dot} **{decision}**` / campaign
  name / `**Why**` (≤3 bullets) / `**Action**` (≤3, ✅-prefixed, with the
  cross-campaign budget-transfer suggestion prepended for KILL cards if one
  exists) / `**Expected Impact**` (💰/📈 + number, or "not enough data") /
  `**Confidence**` (percentage) / a one-line "Technical Evidence" string with
  ROI/ROAS/CTR/Conversion Rate/CPA.
- **Explicit non-invention guarantee**: if no campaign exists for the
  requested category, or no campaigns exist at all, the function returns a
  literal "Not enough evidence to make a reliable recommendation" string
  rather than attempting any answer.

#### `decision_pipeline.py`
Orchestration only — documented in §2.2's data flow. Notable implementation
detail: `get_or_create_default_user()` is idempotent on a hardcoded email
(`owner@workspace.local`), meaning the system is architecturally single-user
even though the schema supports multiple `User` rows.

#### `serializers.py`
- **Purpose**: the single place that turns a `Decision` ORM object into the
  JSON shape every frontend page consumes.
- Computes, **at serialization time** (not stored): `display_decision` (via
  a hardcoded `DISPLAY_LABELS` dict: KILL→STOP, FIX→IMPROVE, INVEST→GROW,
  MONITOR→WAIT), `priority` (calls `priority_engine`), `headline` (a
  templated one-liner per decision, with a special case for MONITOR that
  computes "needs N more days or M more clicks" from the live thresholds in
  `decision_engine`), `root_cause` (calls `root_cause_engine`),
  `problem_bullets` (≤3, mapped from `triggered_metrics` via a fixed
  `PROBLEM_BULLETS` lookup table), `business_impact_phrase` (4 fixed
  sentences, one per decision type), `impact` (calls `impact_estimator`),
  and `evidence` (triggered metrics reformatted with display labels and
  value formatting hints).

#### `dashboard_service.py`
Three public aggregation functions, all documented with exact formulas in
§3 (health score) and verified above (brief/history). One cross-cutting
note: `build_history()`'s Improved/Declined/Stable verdict reuses
`DECISION_BASE_SCORE` (the same dict used for the health score) as a proxy
for "is this decision better than that one" — i.e., trend is computed by
comparing the *category* of the first and last decision via this fixed
score table, not by comparing any KPI value directly.

#### `multimodal_transformer.py`
Confirmed: every method (`encode_kpis`, `encode_text`, `encode_image`,
`fuse_and_predict`) raises `NotImplementedError` unconditionally. Not
imported anywhere outside itself. This is a pure interface sketch.

#### `main.py`
19 routes total (verified by reading the whole file):

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | health check |
| POST | `/campaigns/import` | CSV/Excel upload → full pipeline |
| GET | `/campaigns` | latest decision per campaign, sorted by attention order |
| GET | `/campaigns/{id}` | full detail: decision history, metric history, creatives |
| POST | `/campaigns/{id}/creatives` | upload an image |
| GET | `/campaigns/{id}/creatives` | list images |
| POST | `/campaigns/{id}/reanalyze` | re-run the pipeline on existing metrics |
| GET | `/decisions` | flat decision log, all campaigns, limit param |
| GET | `/dashboard/summary` | health score, best/worst, KPI totals |
| GET | `/advisor/brief` | executive summary + priority-sorted decision list |
| GET | `/advisor/history` | per-campaign decision timelines |
| PATCH | `/campaigns/{id}` | rename / change status (active/paused/archived) |
| POST | `/campaigns/{id}/duplicate` | create a fresh campaign copy (no metrics) |
| GET | `/channels` | list known channels |
| POST | `/integrations/{platform}` | always returns `not_implemented` for the 5 named platforms |
| POST | `/chat` | chat endpoint |

CORS is wide open (`allow_origins=["*"]`) — fine for a local thesis demo,
worth flagging as a limitation if framed as production-ready anywhere.

### 2.4 Frontend architecture (verified)

- **Routing** (`App.jsx`): 4 routes — `/` (Advisor, home), `/history`,
  `/performance`, `/visualisations`. No `/upload` route exists; uploading is
  only possible from the Advisor page's empty state or its "Import More
  Data" button.
- **`Advisor.jsx`** (470 lines): three-state component (`loading` /
  `processing` / `empty` / `ready`, driven by local React state, not a
  router). Empty state shows the upload card; on file select, switches to an
  animated multi-step "AI Processing" screen (fixed 750ms-per-step timer, 8
  steps, ~6s minimum before transitioning) while the real upload request
  runs in parallel; on success, fetches `/advisor/brief` and renders the
  executive summary plus campaigns grouped into 4 sections matching the KFIM
  categories. Each campaign is a `DecisionCard` with inline real action
  buttons (Pause/Archive/Duplicate/Reanalyze/Upload Creative — genuine API
  calls) and "planning" dialogs for actions with no live platform to execute
  them against (Move Budget, Increase Budget, etc. — these show the
  computed recommendation with an explicit "no live platform connected"
  disclaimer, never a fake success state).
- **`History.jsx`**: fetches `/advisor/history`, renders each campaign's
  event timeline as a horizontal scroll of decision chips with dates and
  confidence, plus an Improved/Declined/Stable badge.
- **`Performance.jsx`** / **`Visualisations.jsx`**: the "technical" views —
  KPI tables, a campaign strategy table, and (Visualisations only) bar/
  scatter charts via Recharts. **These two files still use an older color
  palette** (`#7C5CFF`, `#38bdf8`) from a prior design iteration — they were
  not updated in the most recent two color-palette revisions, so the app is
  currently visually inconsistent between the primary Advisor/Chat
  experience and these secondary pages. This is a real, currently-true
  inconsistency, not a hypothetical risk.
- **`AdvisorChat.jsx`**: floating widget, calls `POST /chat`, renders
  `**bold**`-delimited text with `white-space: pre-wrap` so the chat
  template's line breaks/bullets render correctly.

---

## 3. KFIM Rules, Thresholds, and Formulas — Complete Reference

### 3.1 Classification thresholds (`decision_engine.py`, exact values)

```
MIN_CAMPAIGN_AGE_DAYS    = 7      days
MIN_CLICKS_FOR_SIGNAL    = 100    clicks
MIN_COST_FOR_SIGNAL      = 20.0   currency units

KILL_MIN_COST            = 50.0   currency units
KILL_ROI_THRESHOLD       = -10.0  %

INVEST_ROI_THRESHOLD        = 20.0  %
INVEST_MIN_CONVERSION_RATE  = 2.0   %
INVEST_MIN_ROAS              = 2.0   (ratio)
```

### 3.2 Classification logic, in evaluation order (this order matters —
the first matching branch wins)

1. **Data-sufficiency gate** (checked first, overrides everything else):
   `has_enough_data = days_active ≥ 7 AND clicks ≥ 100 AND cost ≥ 20`.
   If false → **MONITOR**, regardless of how good or bad the KPIs look.
2. **KILL**: `cost ≥ 50 AND (conversions == 0 OR roi ≤ -10%)`.
3. **INVEST**: `roi ≥ 20% AND conversions > 0 AND (conversion_rate ≥ 2% OR roas ≥ 2.0)`.
4. **FIX**: everything that falls through 1–3 (the implicit "ambiguous
   middle" bucket — there is no explicit FIX condition; it is whatever is
   left over).

This means a campaign with `roi = 15%` and `conversion_rate = 1%` (below the
INVEST bar but above the KILL bar) lands in FIX by elimination, not because
any FIX-specific rule fired.

### 3.3 Confidence score — exact formulas (rule-derived, no statistical or
probabilistic element, confirmed by direct code reading)

- **MONITOR**: `data_completeness = mean(min(days_active/7, 1), min(clicks/100, 1), min(cost/20, 1))`;
  `confidence = clip(0.95 − 0.35 × data_completeness, 0.55, 0.95)`.
- **KILL**: base `0.6`; `+0.15` if conversions = 0; `+ clip(|roi − (−10)| / 40, 0, 0.25)`
  if ROI is known; clipped to `[0, 0.97]`.
- **INVEST**: base `0.6 + clip((roi − 20) / 60, 0, 0.2)`; `+0.1` if
  conversion_rate ≥ 2%; `+0.1` if ROAS ≥ 2.0; clipped to `[0, 0.97]`.
- **FIX**: base `0.5`; `+0.1` if ROI > 0; clipped to `[0.5, 0.85]`.

**Important for your methodology chapter**: this score has never been
calibrated against outcomes (i.e., there is no evidence that "80% confidence"
decisions are correct 80% of the time). It should be described as a
*transparent certainty heuristic reflecting how far the evidence clears the
decision threshold*, not a calibrated probability.

### 3.4 Business impact formulas (`impact_estimator.py`, exact)

- **KILL → savings**: `daily_cost × 30`, where `daily_cost = total_cost / days_active`.
- **INVEST → revenue lift**: `(daily_revenue × 30) × 0.20` (the 20% figure is
  a hardcoded assumption, stated in-code as matching the "increase budget by
  15–25%" recommendation text — i.e., it is the midpoint-ish of an
  unvalidated recommendation range, not derived from data).
- **FIX → lead increase** (only computed if clicks>0 and conversions>0):
  target conversion rate = `max(current_rate + 1.0%, 2.0%)`; extra
  conversions = `clicks × (target_rate − current_rate) / 100`; extra revenue
  = `extra_conversions × (revenue/conversions)` (average order value).
  If clicks or conversions are zero, returns `None` with a "not enough
  history yet" message instead of a fabricated number.
- **MONITOR**: always `None`, explicit "not enough data" message.
- **Risk/Opportunity/Difficulty/Urgency**: four fixed lookup tables keyed
  only by decision type (e.g. KILL is always `Risk=High, Opportunity=Low,
  Difficulty=Easy, Urgency=Act Today`) — these do **not** vary by campaign
  magnitude, only by category. A KILL campaign losing $50/month and one
  losing $5,000/month get identical risk/urgency labels.

### 3.5 Health score (`dashboard_service.py`, exact)

```
DECISION_BASE_SCORE = {INVEST: 85, MONITOR: 60, FIX: 45, KILL: 15}
per-decision score = clip(base_score + (confidence − 0.5) × 30, 0, 100)
portfolio health score = mean(per-decision score) across all latest decisions
```

---

## 4. Every Implemented Feature (verified working, not aspirational)

- CSV and Excel import with flexible/aliased column matching
- 8 KPI formulas computed from raw metrics (ROI, ROAS, CPL, CPA, Conversion
  Rate, Engagement Rate, CTR, Growth Rate)
- Rule-based 4-way classification (KILL/FIX/INVEST/MONITOR) with explicit,
  inspectable thresholds
- Transparent, rule-derived (non-statistical) confidence scoring
- Triggered-metric evidence attached to every decision
- Root cause labeling (7 distinct labels across the 4 decision types)
- Action recommendations (decision- and metric-specific, up to 3 per campaign)
- Business impact estimation (savings/revenue-lift/lead-increase, each with
  a stated assumption) plus qualitative risk/opportunity/difficulty/urgency
- Cross-campaign budget-transfer suggestions (KILL → names the specific
  INVEST campaign with the highest ROI, and lowest CPA if it coincides)
- Priority ranking (Critical/High/Medium/Low) driving sort order
- Gemini-generated plain-language explanations with deterministic fallback
- Gemini vision commentary on campaign creative images (real, wired into the
  live pipeline — distinct from the unimplemented transformer)
- Real campaign creative image upload/storage/serving
- Decision history (every re-analysis stored as a new row, queryable)
- Chat assistant with LLM-based intent routing + keyword fallback +
  deterministic templated answers
- Real campaign mutations: pause, archive, rename, duplicate, re-analyze
- Honest "not implemented" stubs for 5 named live-platform integrations
- True cold-start (empty database, no fabricated data anywhere)
- Executive summary narrative + estimated monthly portfolio improvement figure
- Portfolio health score
- Decision-timeline / trend view (Improved/Declined/Stable per campaign)
- Technical KPI dashboard and basic charts (bar, scatter) as a secondary view

## 5. Every Limitation (concrete, found by reading the code — not speculative)

- **Minimal automated test coverage.** As of 2026-06-30, exactly one test
  file exists (`backend/tests/test_threshold_consistency.py`, 4 tests,
  pytest added to `requirements.txt`), covering only the cross-module
  threshold-consistency fix. Everything else has been verified manually
  (curl calls + a hand-built CSV with hand-calculated expected outputs) —
  there is no coverage of the KPI engine, the rest of the decision logic,
  the API layer, or the frontend.
- **Confidence score is uncalibrated** — a heuristic, not a probability
  derived from or validated against outcomes.
- **Decision thresholds are unjustified in the code/docs** — no citation,
  no sensitivity analysis, no derivation from data anywhere (ROI ≥20% for
  INVEST, 7-day minimum, etc. are stated as plain constants with no comment
  explaining why those specific numbers).
- ~~**Inconsistent thresholds between modules**~~ **FIXED 2026-06-30**:
  `recommendation_engine.py` and `root_cause_engine.py` previously defined
  their own copies of `LOW_CONVERSION_RATE_THRESHOLD` (1.0% vs 2.0%),
  meaning a campaign's recommended action and its stated root cause could
  disagree. All four consuming modules (`decision_engine.py`,
  `recommendation_engine.py`, `root_cause_engine.py`,
  `impact_estimator.py`) now import `LOW_CONVERSION_RATE_THRESHOLD`,
  `LOW_CTR_THRESHOLD`, and `LOW_ENGAGEMENT_THRESHOLD` from a single new
  module, `thresholds.py`. Verified via `backend/tests/test_threshold_consistency.py`
  (the project's first automated test) and confirmed live against the
  "Loyalty Newsletter Promo" test campaign (conversion rate 1.2%, exactly in
  the previously-disagreeing zone): root cause "Landing Page Problems" now
  correctly pairs with the matching recommendation instead of the unrelated
  generic fallback.
- **Risk/Opportunity/Difficulty/Urgency labels don't scale with magnitude**
  — purely a function of decision category, not campaign size.
- **The $500 priority threshold is an unexplained constant.**
- **`performance_reports` table is fully dead code** — defined, never
  written or read.
- **Redis is provisioned but unused** — `docker-compose.yml` runs a Redis
  container; `requirements.txt` lists `celery[redis]`; nothing in the
  current codebase imports or connects to either.
- **`alembic`, `transformers`, `torch`, `torchvision`, `pgvector` are listed
  in `requirements.txt` but never imported anywhere** — dead dependencies
  inherited from an earlier prototype iteration.
- **No database migrations** — schema changes happen via `create_all`, with
  no version history (despite `alembic` being listed as a dependency).
- **Single-tenant, no authentication** — one hardcoded workspace-owner user.
- **CORS wide open** (`allow_origins=["*"]`).
- **No live platform connectors** — CSV/Excel only; explicitly documented
  as such, not hidden.
- **Frontend visual inconsistency** — `Performance.jsx` and
  `Visualisations.jsx` retain an older color palette not updated in the
  last two design revisions applied to `Advisor.jsx`/`AdvisorChat.jsx`.
- **`ARCHITECTURE.md` is stale relative to the current UI** — it describes
  a single unified priority-sorted list, but the current `Advisor.jsx`
  groups campaigns into 4 explicitly-named KFIM sections (Critical
  Problems / Growth Opportunities / Campaigns to Improve / Campaigns to
  Monitor); it also doesn't mention the `/advisor/history` endpoint,
  `History.jsx`, or the current chat architecture.
- **Gemini free-tier quota is 20 requests/day** — observed directly during
  testing; both the explanation generator and the chat intent router call
  Gemini, so a handful of campaigns analyzed plus a short chat session can
  exhaust it, after which the system silently (and correctly) degrades to
  its deterministic fallbacks.
- **No evaluation against real or expert-reviewed data** — confirmed in
  earlier discussion: testing used only self-constructed synthetic data,
  verified against hand-calculated expectations, not real SME exports or
  independent expert judgment.

## 6. Every Missing Feature (things the thesis describes/implies as future
work or that a reader might expect, and that genuinely do not exist in code)

- No trained ML or DL model of any kind (the "AI" in the system is the rule
  engine for decisions, plus Gemini for phrasing only — confirmed, no
  scikit-learn/XGBoost/PyTorch model is loaded or trained anywhere)
- No SHAP/LIME or any post-hoc explainability library (explainability is
  achieved entirely through the rule engine's own transparent structure)
- No live ad-platform OAuth/API integration of any kind
- No predictive analytics (forecasting future ROI/leads) — explicitly out
  of scope per `ARCHITECTURE.md`
- No automated test suite
- No multi-user/auth system
- No database migration tooling actually wired up
- No CI/CD pipeline configuration found anywhere in the repo
- No image analysis of campaign creatives beyond optional Gemini vision
  commentary (no CNN/ViT/CLIP model — `multimodal_transformer.py` is
  interface-only)
- No expert-review or real-data evaluation results (see §5)

---

## 7. Source Material for Chapters 4, 5, 6

Based on a typical System Design / Implementation / Results structure:

**Chapter 4 (System Design)** can draw directly from §2 (architecture,
module table, data flow, ER-equivalent table list in §2.3) and §3 (the
complete, exact rule specification — this is your core contribution and
should be presented in full, ideally as a formal decision-table or flowchart
derived precisely from §3.1–§3.2).

**Chapter 5 (Implementation)** can draw from §2.3's per-module breakdown
(purpose/algorithm/inputs-outputs for each of the 13 backend modules), the
verified API table in §2.3 (`main.py`), and §4 (implemented feature list,
which can become your implementation checklist/scope statement). The
explicit fallback behaviors (Gemini unavailable → deterministic reason;
intent extraction fails → keyword matching) are good material for a
"robustness/graceful degradation" subsection.

**Chapter 6 (Results)** is the weakest-supported chapter right now — per
§5 and the earlier examiner discussion, there are no results beyond
construction-validation against self-built test data. What you have to
report honestly: the system correctly executes its own specification (7
hand-verified ground-truth campaigns, documented in `test_data/README.md`,
all matching designed expectations). What you do not yet have: any
comparison against real data, expert judgment, or a baseline — this section
cannot honestly claim more than "the implementation is internally
consistent and correct," which is necessary but not sufficient evidence for
a Results chapter. The expert-comparison evaluation discussed previously
remains the highest-leverage next step to give this chapter real content.

---

*This document reflects the codebase exactly as read on 2026-06-30. It will
go stale the moment the code changes — treat it as a snapshot, not a living
document, unless explicitly regenerated.*
