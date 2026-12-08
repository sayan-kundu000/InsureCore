from fastapi import FastAPI, HTTPException
from .analytics import analyze_claims
from .models import (
    AnalyticsRequest,
    AnalyticsResponse,
    ClaimEligibilityRequest,
    ClaimEligibilityResponse,
    QuoteCalculationRequest,
    QuoteCalculationResponse,
)
from .pricing_engine import calculate_quote, evaluate_claim_eligibility

app = FastAPI(
    title="InsureCore Python Pricing & Analytics Service",
    version="1.0.0",
    description="Decimal-accurate rating engine (Assessment 05) and advisory claims analytics (Assessment 06).",
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "insurecore-python-engine"}


@app.post("/v1/pricing/calculate", response_model=QuoteCalculationResponse)
def price_quote(payload: QuoteCalculationRequest) -> QuoteCalculationResponse:
    try:
        return calculate_quote(payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/v1/eligibility/evaluate", response_model=ClaimEligibilityResponse)
def check_eligibility(payload: ClaimEligibilityRequest) -> ClaimEligibilityResponse:
    return evaluate_claim_eligibility(payload)


@app.post("/v1/analytics/claims", response_model=AnalyticsResponse)
def claims_analytics(payload: AnalyticsRequest) -> AnalyticsResponse:
    return analyze_claims(payload)
