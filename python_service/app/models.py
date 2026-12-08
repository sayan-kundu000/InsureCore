from datetime import date
from decimal import Decimal
from typing import List, Optional
from pydantic import BaseModel, Field


class QuoteCalculationRequest(BaseModel):
    product_code: str = Field(..., min_length=2, max_length=40)
    category: str = Field(..., pattern="^(auto|health|home|life|commercial)$")
    coverage_amount: Decimal = Field(..., gt=Decimal("0"))
    deductible: Decimal = Field(..., ge=Decimal("0"))
    applicant_age: int = Field(..., ge=18, le=100)
    risk_score: Decimal = Field(..., ge=Decimal("0"), le=Decimal("100"))
    prior_claims_count: int = Field(default=0, ge=0, le=20)
    rule_version: str = Field(default="2026.2")


class QuoteCalculationResponse(BaseModel):
    rule_version: str
    base_premium: Decimal
    risk_multiplier: Decimal
    deductible_discount: Decimal
    annual_premium: Decimal
    monthly_premium: Decimal
    effective_rate_per_thousand: Decimal


class ClaimEligibilityRequest(BaseModel):
    policy_status: str
    effective_date: date
    expiry_date: date
    incident_date: date
    coverage_limit: Decimal = Field(..., gt=Decimal("0"))
    deductible: Decimal = Field(..., ge=Decimal("0"))
    claimed_amount: Decimal = Field(..., gt=Decimal("0"))
    incident_category: str = Field(..., min_length=2)
    exclusions: List[str] = Field(default_factory=list)
    rule_version: str = Field(default="2026.2")


class ClaimEligibilityResponse(BaseModel):
    eligible: bool
    reason: str
    rule_version: str
    net_payable_estimate: Decimal
    deductible_applied: Decimal
    capped_by_limit: bool


class ClaimRecordInput(BaseModel):
    claim_id: str
    policy_id: str
    product_category: str
    status: str
    claimed_amount: Decimal = Field(..., gt=Decimal("0"))
    coverage_limit: Decimal = Field(..., gt=Decimal("0"))
    processing_hours: Optional[float] = Field(default=None, ge=0)
    days_before_expiry: Optional[int] = None
    incident_category: str = "collision"


class AnalyticsRequest(BaseModel):
    claims: List[ClaimRecordInput]


class AnomalyIndicator(BaseModel):
    claim_id: str
    policy_id: str
    severity: str
    reason: str
    advisory_only: bool = True


class AnalyticsResponse(BaseModel):
    total_claims: int
    volumes_by_status: dict[str, int]
    volumes_by_category: dict[str, int]
    average_processing_hours: float
    total_claimed_amount: Decimal
    anomaly_count: int
    anomalies: List[AnomalyIndicator]
    automated_decision_made: bool = False
    disclaimer: str = (
        "Advisory analytics from synthetic data only; human underwriters and claims officers retain sole decision authority."
    )
