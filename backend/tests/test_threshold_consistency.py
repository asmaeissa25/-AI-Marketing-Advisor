"""Regression test for the conversion-rate threshold inconsistency found
during a code audit: recommendation_engine.py and root_cause_engine.py used
to define their own conversion-rate "low" threshold (1.0% vs 2.0%), so the
recommended action and the stated root cause could disagree for the same
campaign. Both now import LOW_CONVERSION_RATE_THRESHOLD from thresholds.py.

This test would have failed before the fix and must keep passing after any
future change to these modules.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

import decision_engine
import impact_estimator
import recommendation_engine
import root_cause_engine
import thresholds


def test_all_modules_share_the_same_conversion_rate_threshold():
    """No module may define its own copy of this value -- they must all
    resolve back to the single constant in thresholds.py."""
    assert recommendation_engine.LOW_CONVERSION_RATE_THRESHOLD == thresholds.LOW_CONVERSION_RATE_THRESHOLD
    assert root_cause_engine.LOW_CONVERSION_RATE_THRESHOLD == thresholds.LOW_CONVERSION_RATE_THRESHOLD
    assert decision_engine.INVEST_MIN_CONVERSION_RATE == thresholds.LOW_CONVERSION_RATE_THRESHOLD
    assert impact_estimator.FIX_TARGET_CONVERSION_RATE_FLOOR == thresholds.LOW_CONVERSION_RATE_THRESHOLD


def test_ctr_and_engagement_thresholds_are_also_shared():
    """These two already happened to agree before the fix; locking them to
    the same shared source prevents them from silently drifting apart later."""
    assert recommendation_engine.LOW_CTR_THRESHOLD == thresholds.LOW_CTR_THRESHOLD
    assert root_cause_engine.LOW_CTR_THRESHOLD == thresholds.LOW_CTR_THRESHOLD
    assert recommendation_engine.LOW_ENGAGEMENT_THRESHOLD == thresholds.LOW_ENGAGEMENT_THRESHOLD
    assert root_cause_engine.LOW_ENGAGEMENT_THRESHOLD == thresholds.LOW_ENGAGEMENT_THRESHOLD


def _kpis_with_borderline_conversion_rate():
    """A FIX-decision campaign with conversion_rate = 1.5% -- strictly
    between the old mismatched thresholds (1.0% and 2.0%). Healthy CTR and
    engagement rate so only the conversion-rate branch can fire in either
    module, isolating exactly the behavior that was inconsistent."""
    return {
        "ctr": 3.0,
        "engagement_rate": 5.0,
        "conversion_rate": 1.5,
        "growth_rate": 0.0,
        "total_clicks": 1000,
        "total_conversions": 15,
        "total_revenue": 150.0,
        "cpa": 6.67,
    }


def test_recommendation_and_root_cause_agree_in_the_previously_inconsistent_zone():
    """At conversion_rate=1.5%, the old recommendation_engine threshold
    (1.0%) would NOT have flagged this as low, while the old
    root_cause_engine threshold (2.0%) WOULD have -- i.e. the explanation
    would say "Landing Page Problems" while the recommended action would be
    the unrelated generic fallback. After the fix, both must agree this
    conversion rate is low."""
    kpis = _kpis_with_borderline_conversion_rate()

    root_cause = root_cause_engine.analyze(decision_engine.FIX, kpis)
    recommendations = recommendation_engine.generate(decision_engine.FIX, kpis, channel_key="google_ads")
    action_text = " ".join(r["action"] for r in recommendations)

    assert root_cause["label"] == "Landing Page Problems"
    assert "landing page" in action_text.lower() or "retarget" in action_text.lower(), (
        f"root cause says 'Landing Page Problems' but no matching recommendation fired: {recommendations}"
    )


def test_decision_engine_invest_qualification_unchanged():
    """Confirms the refactor did not change KFIM classification behavior:
    a campaign that already qualified for INVEST under the old hardcoded
    2.0% still qualifies under the shared constant."""
    kpis = {
        "total_cost": 500.0,
        "total_conversions": 50,
        "total_clicks": 1000,
        "roi": 50.0,
        "roas": 3.0,
        "conversion_rate": 5.0,
    }
    result = decision_engine.classify(kpis, days_active=10)
    assert result["decision"] == decision_engine.INVEST
