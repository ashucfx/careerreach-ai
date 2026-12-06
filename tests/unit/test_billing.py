import hashlib
import hmac
from datetime import UTC, date, datetime

from careerreach.billing import _month_bounds, _provider_plan_matches, verify_hmac_sha256


def test_checkout_signature_uses_payment_id_and_server_subscription_id() -> None:
    secret = "test-secret"
    message = b"pay_123|sub_456"
    signature = hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()

    assert verify_hmac_sha256(secret, message, signature)
    assert not verify_hmac_sha256(secret, b"pay_123|sub_other", signature)


def test_webhook_signature_is_checked_against_exact_raw_body() -> None:
    secret = "webhook-secret"
    raw_body = b'{"event":"subscription.activated","created_at":1}'
    signature = hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()

    assert verify_hmac_sha256(secret, raw_body, signature)
    assert not verify_hmac_sha256(
        secret, b'{"created_at":1,"event":"subscription.activated"}', signature
    )


def test_usage_period_resets_at_next_utc_month() -> None:
    period_start, resets_at = _month_bounds(datetime(2026, 1, 31, 23, 30, tzinfo=UTC))

    assert period_start == date(2026, 1, 1)
    assert resets_at == datetime(2026, 2, 1, tzinfo=UTC)


def test_checkout_rejects_plan_price_or_frequency_mismatches() -> None:
    provider_plan = {
        "period": "monthly",
        "interval": 1,
        "item": {"amount": 99_900, "currency": "INR"},
    }

    assert _provider_plan_matches(provider_plan, amount_paise=99_900, period="monthly")
    assert not _provider_plan_matches(provider_plan, amount_paise=100, period="monthly")
    assert not _provider_plan_matches(provider_plan, amount_paise=99_900, period="yearly")
