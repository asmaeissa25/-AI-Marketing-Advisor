"""Conceptual Multimodal Decision Transformer -- FUTURE WORK, NOT IMPLEMENTED.

This module is a research placeholder, not a working model. No weights are
trained or loaded here, and nothing in `decision_pipeline.py` calls it -- the
live decision flow is, and remains, the rule-based engine in
`decision_engine.py` plus the LLM explainer in `llm_explainer.py`.

What this sketches is the intended extension point for a thesis follow-up:
a transformer-based fusion model that would take the three modalities the
system already collects --

    1. Numerical KPIs       (ROI, ROAS, CPL, CPA, conversion rate, ...)
    2. Marketing text       (campaign name/copy, the rule engine's reasoning)
    3. Campaign creatives   (the images uploaded via /campaigns/{id}/creatives)

-- and encode each into a shared embedding space for a fusion head that
predicts (or augments) the KILL/FIX/INVEST/MONITOR decision, e.g.:

    KPI vector   --[tabular encoder]--+
    Text         --[text encoder]-----+--> [fusion / cross-attention] --> decision logits
    Image        --[vision encoder]---+

Every method below raises NotImplementedError on purpose: the interface is
the deliverable here, not an implementation. Wiring real encoders in would
be the natural next research iteration after this thesis.
"""

from dataclasses import dataclass
from typing import Optional


@dataclass
class MultimodalCampaignInput:
    kpis: dict
    text: str
    image_paths: list


class MultimodalDecisionTransformer:
    """Placeholder interface for a future KPI + text + image fusion model."""

    def __init__(self, kpi_dim: int = 16, text_embed_dim: int = 768, image_embed_dim: int = 768):
        self.kpi_dim = kpi_dim
        self.text_embed_dim = text_embed_dim
        self.image_embed_dim = image_embed_dim

    def encode_kpis(self, kpis: dict):
        """Would project the numeric KPI dict into a fixed-size tabular embedding."""
        raise NotImplementedError("Conceptual placeholder -- no tabular encoder is trained.")

    def encode_text(self, text: str):
        """Would embed campaign copy / the rule engine's reasoning text."""
        raise NotImplementedError("Conceptual placeholder -- no text encoder is wired in.")

    def encode_image(self, image_path: str):
        """Would embed a campaign creative via a vision backbone (e.g. ViT/CLIP)."""
        raise NotImplementedError("Conceptual placeholder -- no vision encoder is wired in.")

    def fuse_and_predict(self, sample: MultimodalCampaignInput) -> Optional[dict]:
        """Would cross-attend over the three modality embeddings and output
        decision logits + an attention-based explanation. Not implemented:
        the system's real explanations come from decision_engine.py instead."""
        raise NotImplementedError(
            "MultimodalDecisionTransformer is a research placeholder for future work, "
            "not a trained model. The live pipeline uses the rule-based decision engine."
        )
