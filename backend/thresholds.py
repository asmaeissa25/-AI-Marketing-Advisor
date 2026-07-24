"""Shared KPI thresholds used across the decision-support modules.

Single source of truth so the decision engine, recommendation engine, root
cause engine, and impact estimator can never silently disagree on what
counts as "low" (or "good enough") for a given metric. An earlier code audit
found `recommendation_engine.py` and `root_cause_engine.py` defining their
own, different conversion-rate thresholds (1.0% vs. 2.0%), which meant a
campaign's recommended action and its stated root cause could disagree.
This module fixes that by giving every consumer the same constant.

Each constant documents which modules use it and for what purpose.
"""

# Click-through rate below this is considered low. Used to:
# - flag "Poor Audience Targeting" as the root cause (root_cause_engine.py)
# - trigger the "improve targeting" recommendation (recommendation_engine.py)
LOW_CTR_THRESHOLD = 1.0  # %

# Engagement rate below this is considered low. Used to:
# - flag "Weak Creative" as the root cause (root_cause_engine.py)
# - trigger the "refresh creatives" recommendation (recommendation_engine.py)
LOW_ENGAGEMENT_THRESHOLD = 1.5  # %

# Conversion rate below this is considered low/unhealthy. This is the single
# canonical conversion-rate bar used throughout the system:
# - decision_engine.py: the minimum conversion rate to help qualify a
#   campaign for INVEST (alongside the ROI/ROAS conditions)
# - root_cause_engine.py: the bar below which "Landing Page Problems" fires
# - recommendation_engine.py: the bar below which the landing-page-audit /
#   retargeting recommendation fires (previously mismatched at 1.0%, the
#   bug this module fixes)
# - impact_estimator.py: the floor used as a realistic FIX improvement target
LOW_CONVERSION_RATE_THRESHOLD = 2.0  # %
