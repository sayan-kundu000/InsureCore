from datetime import date
from decimal import Decimal
import httpx
import pytest
from app.main import app
from app.models import ClaimEligibilityRequest, QuoteCalculationRequest
from app.pricing_engine import calculate_quote, evaluate_claim_eligibility


def test_decimal_quote_precision_and_rule_versions():
    req_v1 = QuoteCalculationRequest(
        product_code="AUTO-SHIELD",
        category="auto",
        coverage_amount=Decimal("50000.00"),
        deductible=Decimal("1000.00"),
        applicant_age=32,
        risk_score=Decimal("20.00"),
        prior_claims_count=0,
        rule_version="2026.1",
    )
    req_v2 = req_v1.model_copy(update={"rule_version": "2026.2"})
    r1 = calculate_quote(req_v1)
    r2 = calculate_quote(req_v2)
    assert isinstance(r1.annual_premium, Decimal)
    assert r2.annual_premium > r1.annual_premium
    assert r1.monthly_premium == (r1.annual_premium / Decimal("12")).quantize(Decimal("0.01"))


def test_quote_rejects_invalid_rule_or_deductible():
    with pytest.raises(ValueError, match="Unsupported rule_version"):
        calculate_quote(
            QuoteCalculationRequest(
                product_code="AUTO-SHIELD",
                category="auto",
                coverage_amount=Decimal("25000.00"),
                deductible=Decimal("500.00"),
                applicant_age=30,
                risk_score=Decimal("10"),
                rule_version="1999.0",
            )
        )
    with pytest.raises(ValueError, match="Deductible must be strictly less"):
        calculate_quote(
            QuoteCalculationRequest(
                product_code="AUTO-SHIELD",
                category="auto",
                coverage_amount=Decimal("25000.00"),
                deductible=Decimal("25000.00"),
                applicant_age=30,
                risk_score=Decimal("10"),
            )
        )


def test_eligibility_boundaries_and_exclusions():
    expired = evaluate_claim_eligibility(
        ClaimEligibilityRequest(
            policy_status="expired",
            effective_date=date(2025, 1, 1),
            expiry_date=date(2026, 1, 1),
            incident_date=date(2025, 6, 1),
            coverage_limit=Decimal("50000.00"),
            deductible=Decimal("500.00"),
            claimed_amount=Decimal("4000.00"),
            incident_category="collision",
        )
    )
    assert expired.eligible is False
    assert expired.net_payable_estimate == Decimal("0.00")

    excluded = evaluate_claim_eligibility(
        ClaimEligibilityRequest(
            policy_status="active",
            effective_date=date(2026, 1, 1),
            expiry_date=date(2027, 1, 1),
            incident_date=date(2026, 6, 1),
            coverage_limit=Decimal("50000.00"),
            deductible=Decimal("500.00"),
            claimed_amount=Decimal("4000.00"),
            incident_category="racing",
            exclusions=["racing", "dui"],
        )
    )
    assert excluded.eligible is False
    assert "excluded" in excluded.reason.lower()

    capped = evaluate_claim_eligibility(
        ClaimEligibilityRequest(
            policy_status="active",
            effective_date=date(2026, 1, 1),
            expiry_date=date(2027, 1, 1),
            incident_date=date(2026, 6, 1),
            coverage_limit=Decimal("10000.00"),
            deductible=Decimal("500.00"),
            claimed_amount=Decimal("15000.00"),
            incident_category="collision",
            exclusions=["racing"],
        )
    )
    assert capped.eligible is True
    assert capped.capped_by_limit is True
    assert capped.net_payable_estimate == Decimal("10000.00")


@pytest.mark.asyncio
async def test_fastapi_endpoints_and_advisory_analytics():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        h = await client.get("/health")
        assert h.status_code == 200
        assert h.json()["status"] == "ok"

        calc = await client.post(
            "/v1/pricing/calculate",
            json={
                "product_code": "HEALTH-PLUS",
                "category": "health",
                "coverage_amount": "100000.00",
                "deductible": "1000.00",
                "applicant_age": 40,
                "risk_score": "15.0",
                "prior_claims_count": 0,
                "rule_version": "2026.2",
            },
        )
        assert calc.status_code == 200
        assert Decimal(calc.json()["annual_premium"]) > Decimal("0")

        bad = await client.post(
            "/v1/pricing/calculate",
            json={
                "product_code": "HEALTH-PLUS",
                "category": "health",
                "coverage_amount": "100000.00",
                "deductible": "1000.00",
                "applicant_age": 40,
                "risk_score": "15.0",
                "rule_version": "bad",
            },
        )
        assert bad.status_code == 422

        analytics = await client.post(
            "/v1/analytics/claims",
            json={
                "claims": [
                    {
                        "claim_id": "CLM-1",
                        "policy_id": "POL-1",
                        "product_category": "auto",
                        "status": "under_review",
                        "claimed_amount": "45000.00",
                        "coverage_limit": "50000.00",
                        "processing_hours": 14.5,
                        "days_before_expiry": 3,
                    },
                    {
                        "claim_id": "CLM-2",
                        "policy_id": "POL-1",
                        "product_category": "auto",
                        "status": "submitted",
                        "claimed_amount": "3200.00",
                        "coverage_limit": "50000.00",
                        "processing_hours": 6.0,
                        "days_before_expiry": 40,
                    },
                ]
            },
        )
        assert analytics.status_code == 200
        body = analytics.json()
        assert body["total_claims"] == 2
        assert body["automated_decision_made"] is False
        assert body["anomaly_count"] >= 3
