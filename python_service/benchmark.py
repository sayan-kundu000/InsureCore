import time
from decimal import Decimal
from app.models import QuoteCalculationRequest
from app.pricing_engine import calculate_quote


def run_benchmark(iterations: int = 5000) -> None:
    sample = QuoteCalculationRequest(
        product_code="AUTO-SHIELD",
        category="auto",
        coverage_amount=Decimal("50000.00"),
        deductible=Decimal("1000.00"),
        applicant_age=34,
        risk_score=Decimal("28.50"),
        prior_claims_count=1,
        rule_version="2026.2",
    )
    t0 = time.perf_counter()
    result = None
    for _ in range(iterations):
        result = calculate_quote(sample)
    elapsed_ms = (time.perf_counter() - t0) * 1000
    print(
        f"Benchmark: {iterations} Decimal quote calculations in {elapsed_ms:.2f} ms "
        f"({iterations / (elapsed_ms / 1000):.0f} ops/sec). Sample annual={result.annual_premium}"
    )


if __name__ == "__main__":
    run_benchmark()
