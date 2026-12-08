from collections import Counter
from decimal import Decimal, ROUND_HALF_UP
from .models import AnalyticsRequest, AnalyticsResponse, AnomalyIndicator


def analyze_claims(req: AnalyticsRequest) -> AnalyticsResponse:
    """Compute synthetic claims analytics and advisory anomaly flags without auto-deciding claims."""
    status_counts: Counter[str] = Counter()
    category_counts: Counter[str] = Counter()
    policy_claim_counts: Counter[str] = Counter()
    proc_hours: list[float] = []
    total_claimed = Decimal("0.00")
    anomalies: list[AnomalyIndicator] = []

    for c in req.claims:
        status_counts[c.status] += 1
        category_counts[c.product_category] += 1
        policy_claim_counts[c.policy_id] += 1
        total_claimed += c.claimed_amount
        if c.processing_hours is not None:
            proc_hours.append(c.processing_hours)

        ratio = c.claimed_amount / c.coverage_limit
        if ratio >= Decimal("0.85"):
            anomalies.append(
                AnomalyIndicator(
                    claim_id=c.claim_id,
                    policy_id=c.policy_id,
                    severity="high",
                    reason=f"Claimed amount reaches {(ratio * Decimal('100')).quantize(Decimal('0.1'))}% of policy limit.",
                )
            )
        if c.days_before_expiry is not None and 0 <= c.days_before_expiry <= 7:
            anomalies.append(
                AnomalyIndicator(
                    claim_id=c.claim_id,
                    policy_id=c.policy_id,
                    severity="medium",
                    reason=f"Incident filed {c.days_before_expiry} day(s) before policy expiry boundary.",
                )
            )

    for c in req.claims:
        if policy_claim_counts[c.policy_id] > 1:
            anomalies.append(
                AnomalyIndicator(
                    claim_id=c.claim_id,
                    policy_id=c.policy_id,
                    severity="high",
                    reason=f"Multiple claims ({policy_claim_counts[c.policy_id]}) detected on policy {c.policy_id}.",
                )
            )

    avg_hours = round(sum(proc_hours) / len(proc_hours), 2) if proc_hours else 0.0

    return AnalyticsResponse(
        total_claims=len(req.claims),
        volumes_by_status=dict(status_counts),
        volumes_by_category=dict(category_counts),
        average_processing_hours=avg_hours,
        total_claimed_amount=total_claimed.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
        anomaly_count=len(anomalies),
        anomalies=anomalies,
        automated_decision_made=False,
    )
