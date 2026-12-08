from decimal import Decimal, ROUND_HALF_UP
from .models import (
    ClaimEligibilityRequest,
    ClaimEligibilityResponse,
    QuoteCalculationRequest,
    QuoteCalculationResponse,
)

MONEY_QUANT = Decimal("0.01")
FACTOR_QUANT = Decimal("0.0001")

RULE_TABLES = {
    "2026.1": {
        "auto": Decimal("14.00"),
        "health": Decimal("21.00"),
        "home": Decimal("9.50"),
        "life": Decimal("6.25"),
        "commercial": Decimal("18.00"),
        "claims_surcharge": Decimal("0.12"),
    },
    "2026.2": {
        "auto": Decimal("14.50"),
        "health": Decimal("22.00"),
        "home": Decimal("9.80"),
        "life": Decimal("6.50"),
        "commercial": Decimal("19.20"),
        "claims_surcharge": Decimal("0.15"),
    },
}


def _money(val: Decimal) -> Decimal:
    return val.quantize(MONEY_QUANT, rounding=ROUND_HALF_UP)


def calculate_quote(req: QuoteCalculationRequest) -> QuoteCalculationResponse:
    """Compute exact Decimal premiums under explicit versioned rating rules."""
    if req.rule_version not in RULE_TABLES:
        raise ValueError(f"Unsupported rule_version '{req.rule_version}'")
    if req.deductible >= req.coverage_amount:
        raise ValueError("Deductible must be strictly less than coverage amount")

    rules = RULE_TABLES[req.rule_version]
    rate_per_k = rules[req.category]
    coverage_thousands = req.coverage_amount / Decimal("1000")
    base_premium = coverage_thousands * rate_per_k

    # Age & risk multiplier computed in Decimal (never float)
    age_load = Decimal("1.18") if req.applicant_age < 25 else (
        Decimal("1.12") if req.applicant_age >= 65 else Decimal("1.00")
    )
    risk_load = Decimal("1.00") + (req.risk_score / Decimal("200"))
    prior_load = Decimal("1.00") + (Decimal(req.prior_claims_count) * rules["claims_surcharge"])
    risk_multiplier = (age_load * risk_load * prior_load).quantize(FACTOR_QUANT, rounding=ROUND_HALF_UP)

    deductible_ratio = min(Decimal("0.20"), (req.deductible / req.coverage_amount) * Decimal("4"))
    deductible_discount = (Decimal("1.00") - deductible_ratio).quantize(FACTOR_QUANT, rounding=ROUND_HALF_UP)

    annual = _money(max(Decimal("120.00"), base_premium * risk_multiplier * deductible_discount))
    monthly = _money(annual / Decimal("12"))
    effective_rate = _money((annual / req.coverage_amount) * Decimal("1000"))

    return QuoteCalculationResponse(
        rule_version=req.rule_version,
        base_premium=_money(base_premium),
        risk_multiplier=risk_multiplier,
        deductible_discount=deductible_discount,
        annual_premium=annual,
        monthly_premium=monthly,
        effective_rate_per_thousand=effective_rate,
    )


def evaluate_claim_eligibility(req: ClaimEligibilityRequest) -> ClaimEligibilityResponse:
    """Evaluate claim eligibility against policy lifecycle, effective dates, exclusions, and limits."""
    normalized_status = req.policy_status.strip().lower()
    if normalized_status != "active":
        return ClaimEligibilityResponse(
            eligible=False,
            reason=f"Policy status '{req.policy_status}' is not active on incident date.",
            rule_version=req.rule_version,
            net_payable_estimate=Decimal("0.00"),
            deductible_applied=Decimal("0.00"),
            capped_by_limit=False,
        )

    if not (req.effective_date <= req.incident_date <= req.expiry_date):
        return ClaimEligibilityResponse(
            eligible=False,
            reason=(
                f"Incident date {req.incident_date.isoformat()} falls outside policy period "
                f"[{req.effective_date.isoformat()}..{req.expiry_date.isoformat()}]."
            ),
            rule_version=req.rule_version,
            net_payable_estimate=Decimal("0.00"),
            deductible_applied=Decimal("0.00"),
            capped_by_limit=False,
        )

    normalized_category = req.incident_category.strip().lower()
    normalized_exclusions = {exc.strip().lower() for exc in req.exclusions}
    if normalized_category in normalized_exclusions:
        return ClaimEligibilityResponse(
            eligible=False,
            reason=f"Incident category '{req.incident_category}' is excluded by policy terms.",
            rule_version=req.rule_version,
            net_payable_estimate=Decimal("0.00"),
            deductible_applied=Decimal("0.00"),
            capped_by_limit=False,
        )

    if req.claimed_amount <= req.deductible:
        return ClaimEligibilityResponse(
            eligible=False,
            reason=(
                f"Claimed amount {req.claimed_amount} does not exceed policy deductible {req.deductible}."
            ),
            rule_version=req.rule_version,
            net_payable_estimate=Decimal("0.00"),
            deductible_applied=_money(req.claimed_amount),
            capped_by_limit=False,
        )

    after_deductible = req.claimed_amount - req.deductible
    capped = after_deductible > req.coverage_limit
    net_payable = _money(min(after_deductible, req.coverage_limit))

    return ClaimEligibilityResponse(
        eligible=True,
        reason="Claim satisfies active status, coverage dates, exclusions, and deductible threshold.",
        rule_version=req.rule_version,
        net_payable_estimate=net_payable,
        deductible_applied=_money(req.deductible),
        capped_by_limit=capped,
    )
