# Architecture: AI-Driven Marketing Decision Framework

## What this system is

This project's contribution is **not a dashboard** -- it is an **AI Marketing
Advisor** that answers one question for an SME owner with no marketing
background: *"What should I do next?"* The technical artifact underneath is
the **KFIM Decision Framework** (Kill / Fix / Invest / Monitor), which turns
raw campaign metrics into one of four evidence-based decisions:

```
KILL      stop spending, reallocate budget       <- shown to the owner as STOP
FIX       optimization opportunity identified    <- shown to the owner as IMPROVE
INVEST    scale budget, campaign is profitable   <- shown to the owner as GROW
MONITOR   insufficient data, wait                <- shown to the owner as WAIT
```

**KFIM is the technical/thesis name; STOP/IMPROVE/GROW/WAIT is the business-facing
label.** This is a deliberate two-layer design, not a renaming inconsistency:
the business owner sees plain-language advice first (`display_decision`,
`headline`, `root_cause`, `impact`), and the technical KFIM classification
(`decision`, `confidence`, `triggered_metrics`, raw KPIs) is revealed only on
demand, behind a "Technical details" toggle. `serializers.py`'s
`DISPLAY_LABELS` dict is the single source of truth for this mapping --
nothing else in the engine was renamed, so the rule-based logic, thresholds,
and database values stay exactly as validated.

Each decision carries the metrics that triggered it, a confidence score, a
deterministic reason, a root-cause label, an LLM-generated plain-English
explanation, a prioritized recommended action, and an estimated business
impact. The Advisor page, charts, and chat are consumers of that framework's
output, not the framework itself.

## Cold-start by design

The system holds **no seeded, sample, or randomly generated data**. A fresh
deployment has an empty database -- no users beyond a single placeholder
workspace owner created lazily on first upload, no campaigns, no KPIs, no
decisions. Every screen has an explicit empty state ("No marketing data
uploaded yet. Upload CSV/Excel data to begin analysis.") rather than
fabricated placeholder numbers. All decisions in the system are derived
exclusively from data a user actually imports.

## Pipeline overview

```mermaid
flowchart LR
    subgraph Ingestion["Data Ingestion (active)"]
        CSV["CSV / Excel upload\n(reach, impressions, engagement,\nclicks, leads, conversions, cost, revenue)"]
        IMG["Campaign creative upload\n(images, per campaign)"]
    end

    subgraph Future["Data Ingestion (future work, not implemented)"]
        FB[Facebook Insights]
        IG[Instagram Insights]
        TT[TikTok Analytics]
        GA[Google Ads]
        GAN[Google Analytics]
    end

    CSV --> KPI["KPI Engine\nROI, ROAS, CPL, CPA,\nConversion Rate, Engagement Rate,\nCTR, Growth Rate"]
    KPI --> DEC["KFIM Decision Engine (rule-based)\nKILL / FIX / INVEST / MONITOR\n+ triggered metrics + confidence"]
    DEC --> REC["Recommendation Engine\naction per decision + weak metric"]
    DEC --> RC["Root Cause Engine\nWeak Creative, Poor Targeting,\nLanding Page Problems, High Acquisition Cost..."]
    DEC --> IMP["Impact Estimator\nestimated savings / revenue lift / lead increase\n+ risk level + opportunity level"]
    DEC --> XAI["Explainable AI layer\nreason, triggered metrics, confidence"]
    REC --> LLM["LLM Explainer (Gemini, + vision\nwhen a creative is attached)\nplain-English explanation\nfallback: deterministic reason"]
    XAI --> LLM
    RC --> BRIEF
    IMP --> BRIEF
    LLM --> DB[("PostgreSQL\nCampaigns, KPIs, Decisions,\nRecommendations, Creatives")]
    IMG --> DB
    DB --> API["FastAPI"]
    API --> BRIEF["Daily AI Business Brief\n(STOP/IMPROVE/GROW/WAIT, plain language)"]
    API --> DASH["Performance / Visualisations / Chat\n(technical KFIM view)"]

    Future -.not wired in.-> Ingestion
```

## The decision framework in detail

| Stage | Module | Responsibility |
|---|---|---|
| Ingestion | `csv_import.py` | Flexible column-name matching for CSV/Excel marketing metrics |
| Ingestion | `main.py` (`/campaigns/{id}/creatives`) | Stores campaign creative images as a second data modality |
| KPI Engine | `kpi_engine.py` | Computes ROI, ROAS, CPL, CPA, conversion rate, engagement rate, CTR, growth rate from raw metrics |
| Decision Engine | `decision_engine.py` | Rule-based classification into KILL/FIX/INVEST/MONITOR, with explicit thresholds and a transparent (non-ML) confidence score |
| Recommendation Engine | `recommendation_engine.py` | Maps the decision + the specific weak/strong metric to a concrete action |
| Root Cause Engine | `root_cause_engine.py` | Names *why* in business terms (Weak Creative, Poor Audience Targeting, Landing Page Problems, High Acquisition Cost, No Conversions, Strong Audience Match, Insufficient Data) using the same thresholds the recommendation engine uses, so the two stay consistent |
| Business Impact Estimator | `impact_estimator.py` | Heuristic, fully explained (not ML-predicted) estimate of savings / revenue lift / lead increase, plus a qualitative risk level and opportunity level per decision |
| Priority Engine | `priority_engine.py` | Ranks every decision Critical/High/Medium/Low from its category and impact size -- the sort order behind the unified "Today's Decisions" list |
| Explainable AI | `decision_engine.py` (`triggered_metrics`) + `serializers.py` | Every decision response exposes: triggered metrics ("Evidence"), confidence score, reasoning, root cause, recommended action, estimated impact, priority |
| LLM layer | `llm_explainer.py`, `chatbot_agent.py` | Gemini rewrites the rule-based reasoning into plain language (and comments on the campaign creative image when one is attached -- see below); never the source of the decision itself, and never required for the system to function (deterministic fallback) |
| Daily Brief | `dashboard_service.py` (`build_brief`) | Builds the AI Executive Summary narrative, the estimated monthly improvement figure, cross-campaign budget-transfer suggestions (KILL -> the strongest INVEST candidate, by ROI/CPA), and the single priority-sorted decision list the Advisor page renders |
| Orchestration | `decision_pipeline.py` | Wires ingestion -> KPI engine -> decision engine -> recommendation + root-cause + impact -> LLM -> persistence |

This separation is intentional for the thesis: the **decision-making logic is
fully rule-based and auditable**. The LLM only rephrases an already-made,
already-explainable decision -- it cannot override it, and the system
degrades gracefully (same decisions, slightly more terse explanations) if the
LLM is unavailable.

## Explainability contract

Every decision returned by the API (`GET /campaigns`, `GET /campaigns/{id}`,
`GET /decisions`) carries, unconditionally:

- `triggered_metrics` -- the exact metric/value/threshold comparisons that produced the decision
- `confidence` -- a transparent score in [0, 1] derived from how far the metrics sit from the decision boundary, not a trained model's probability
- `reason` -- the deterministic, rule-based explanation
- `explanation` -- the LLM-rephrased version of `reason` (falls back to `reason` verbatim if the LLM is unavailable)
- `recommendations` -- the recommended action(s), each with a category and priority
- `root_cause` -- a plain-language label + detail for *why* (see Root Cause Engine above)
- `impact` -- estimated savings / revenue lift / lead increase, plus `risk_level` and `opportunity_level`, each with a `basis` string explaining the calculation

## UX philosophy: business advice first, technical classification second

This is not an analytics dashboard -- it begins *after* analytics. The app
has exactly one screen, `Advisor.jsx` (route `/`), that transforms across
three states:

1. **Empty state.** No dataset, no charts, no KPIs -- a single centered card:
   "Welcome to AI Marketing Advisor," supported formats (CSV/Excel, optional
   per-campaign images), one "Import Dataset" button, "No dataset uploaded
   yet." This is also where uploading happens; there is no separate Upload
   page or nav item.
2. **AI Processing screen.** A sequence of step messages ("Reading your
   dataset...", "Applying the KFIM Decision Framework...", "Generating AI
   recommendations...") while the import runs, paced to feel like the AI is
   working rather than instant.
3. **The Advisor.** An **AI Executive Summary** (a narrative paragraph plus
   the Business Health Score, STOP/IMPROVE/GROW/WAIT counts, and the
   estimated monthly improvement number), followed by a single
   **Today's Decisions** list -- every campaign, one card each, sorted by
   `priority_engine.py` (Critical first, then High, Medium, Low), not split
   into separate chart-like sections. Each card leads with the AI Insight,
   Root Cause Analysis, Evidence (only the triggering metrics), and Business
   Impact; the KFIM technical classification (confidence, full KPI grid, the
   rule-based reason) sits behind a "Technical Evidence" toggle, never the
   first thing shown. Charts live on the separate, deliberately secondary
   "Insights" nav page.

**Action cards make no false claims.** Each decision category exposes
buttons (`Pause Campaign`, `Increase Budget`, `Upload New Creative`, etc.).
Buttons that change something this system actually owns are real database
mutations: `PATCH /campaigns/{id}` (pause/archive/rename),
`POST /campaigns/{id}/duplicate`, `POST /campaigns/{id}/creatives` (upload),
and `POST /campaigns/{id}/reanalyze`. Buttons that would require a live ad
platform connection that doesn't exist (`Move Budget`, `Increase Budget`,
`Change Target Audience`, `Launch Retargeting`, `Improve Landing Page`) open
a dialog showing the real, calculated recommendation with an explicit
disclaimer that no live platform is connected -- they never pretend an
external action happened.

## Multimodal data and the conceptual transformer extension

The system already collects two modalities per campaign: **numerical KPIs**
and **campaign creative images** (`/campaigns/{id}/creatives`). A third,
**marketing text**, exists implicitly in campaign names and the rule engine's
generated reasoning.

**Two different things both called "multimodal" exist here, and they must not
be confused:**

1. **Real, working: Gemini vision in `llm_explainer.py`.** When a campaign has
   an uploaded creative, its image is attached directly to the same Gemini
   call that generates the plain-language explanation, and the model is asked
   to comment on the creative if it's plausibly relevant. This is an
   off-the-shelf multimodal LLM capability -- no custom training, just an
   image input to an existing API -- and it is genuinely wired into the live
   pipeline (`decision_pipeline.py` fetches the campaign's latest creative and
   passes its path through).
2. **Conceptual, not implemented: `multimodal_transformer.py`.** A
   custom-trained fusion transformer combining KPIs + text + images is a
   *future-work* placeholder, described below. It is never called by the live
   pipeline.

Conflating these two would overclaim the thesis's contribution -- (1) is a
real feature built on an existing tool, (2) is the proposed research
direction this thesis motivates but does not build.

`multimodal_transformer.py` defines a placeholder interface,
`MultimodalDecisionTransformer`, sketching how a future research iteration
could fuse these three modalities through a transformer-based encoder/fusion
architecture:

```mermaid
flowchart TB
    K["KPI vector\n(ROI, ROAS, CPL, CPA, ...)"] --> KE["Tabular encoder"]
    T["Marketing text\n(campaign copy, rule-engine reasoning)"] --> TE["Text encoder"]
    I["Campaign creative image"] --> IE["Vision encoder\n(e.g. ViT / CLIP)"]
    KE --> F["Fusion layer\n(cross-attention)"]
    TE --> F
    IE --> F
    F --> O["Decision logits +\nattention-based explanation"]

    style F fill:#6366f1,color:#fff
    style O fill:#10b981,color:#fff
```

**This is explicitly not implemented.** No weights are trained, no encoder is
wired in, and `decision_pipeline.py` never calls this module -- every method
in it raises `NotImplementedError` by design. It exists purely to make the
extension point concrete for the thesis's future-work discussion: the data
the system already gathers (KPIs + creatives) is exactly what such a model
would need, so the path from "rule-based system" to "learned multimodal
system" is architecturally prepared without overclaiming it has been built.

## Future work (explicitly out of scope today)

- **Live platform connectors** (Facebook Insights, Instagram Insights, TikTok
  Analytics, Google Ads, Google Analytics): no OAuth flow, no scheduled sync,
  no live data. `POST /integrations/{platform}` returns a `not_implemented`
  status with a message directing the user to export and upload CSV/Excel
  instead. Surfaced in the UI under "Future Work -- Planned Live Connectors,"
  separated from the active CSV/Excel and creative-image upload tools.
- **Predictive modeling** (future ROI / lead forecasting): out of scope for
  this iteration.
- **The multimodal transformer** described above.

## Data model

```
users(id, name, email, business_name)
channels(id, key, display_name, is_live_connector)
campaigns(id, user_id, channel_id, name, status, start_date)
  -- status: active | paused | archived (paused/archived via real action-card mutations)
campaign_metrics(id, campaign_id, date, reach, impressions, engagement,
                  clicks, leads, conversions, cost, revenue)
campaign_creatives(id, campaign_id, filename, file_path, uploaded_at)
kpi_snapshots(id, campaign_id, roi, roas, cpl, cpa, conversion_rate,
              engagement_rate, ctr, growth_rate, totals..., days_active)
decisions(id, campaign_id, kpi_snapshot_id, decision, confidence, reason,
          llm_explanation, triggered_metrics)
recommendations(id, decision_id, action, category, priority)
performance_reports(id, user_id, period_start, period_end, summary)
```

`decisions` doubles as the system's decision history: every re-analysis
inserts a new row rather than overwriting the previous one, so a campaign's
full decision trajectory over time is preserved and queryable.
