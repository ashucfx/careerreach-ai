from __future__ import annotations

import hashlib
import hmac
import json
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from datetime import UTC, date, datetime, time, timedelta
from typing import Any, Literal, cast
from urllib.parse import quote
from uuid import UUID, uuid4

import httpx
from psycopg import AsyncConnection
from psycopg.rows import dict_row

from .config import Settings
from .schemas import (
    BillingAccountStatus,
    BillingCheckoutSession,
    BillingPlan,
    BillingStatusResponse,
    BillingUsage,
)

BillingPlanKey = Literal["pro_monthly", "pro_annual"]
BillingFeature = Literal["discoveries", "drafts"]
BillingStatus = Literal[
    "creating",
    "created",
    "authenticated",
    "active",
    "pending",
    "halted",
    "paused",
    "cancelled",
    "completed",
    "expired",
    "failed",
]

_CURRENT_STATUSES = (
    "creating",
    "created",
    "authenticated",
    "active",
    "pending",
    "halted",
    "paused",
)
_PROVIDER_STATUSES = {
    "created",
    "authenticated",
    "active",
    "pending",
    "halted",
    "paused",
    "cancelled",
    "completed",
    "expired",
}
_SUBSCRIPTION_EVENTS = {
    "subscription.activated",
    "subscription.authenticated",
    "subscription.charged",
    "subscription.cancelled",
    "subscription.completed",
    "subscription.expired",
    "subscription.halted",
    "subscription.paused",
    "subscription.pending",
    "subscription.resumed",
    "subscription.updated",
}
_PLAN_NAMES: dict[BillingPlanKey, str] = {
    "pro_monthly": "CareerReach Pro · Monthly",
    "pro_annual": "CareerReach Pro · Annual",
}


class BillingConfigurationError(RuntimeError):
    pass


class BillingProviderError(RuntimeError):
    pass


class BillingSignatureError(ValueError):
    pass


class BillingSubscriptionConflict(ValueError):
    pass


class BillingSubscriptionNotFound(LookupError):
    pass


class BillingLimitReached(ValueError):
    def __init__(self, feature: BillingFeature, limit: int) -> None:
        self.feature = feature
        self.limit = limit
        label = "contact discoveries" if feature == "discoveries" else "personalized drafts"
        super().__init__(
            f"You’ve reached this month’s {limit} {label}. "
            "Upgrade to CareerReach Pro for a higher monthly limit."
        )


def verify_hmac_sha256(secret: str, message: bytes, signature: str) -> bool:
    expected = hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature.casefold())


def _utc_datetime(value: object) -> datetime | None:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    try:
        return datetime.fromtimestamp(value, UTC)
    except (OverflowError, OSError, ValueError):
        return None


def _as_mapping(value: object) -> dict[str, Any] | None:
    return cast(dict[str, Any], value) if isinstance(value, dict) else None


def _provider_plan_matches(
    payload: object, *, amount_paise: int, period: Literal["monthly", "yearly"]
) -> bool:
    plan = _as_mapping(payload)
    item = _as_mapping(plan.get("item")) if plan is not None else None
    return (
        plan is not None
        and item is not None
        and plan.get("period") == period
        and plan.get("interval") == 1
        and item.get("amount") == amount_paise
        and item.get("currency") == "INR"
    )


def _month_bounds(now: datetime) -> tuple[date, datetime]:
    month_start = now.date().replace(day=1)
    next_month = (month_start.replace(day=28) + timedelta(days=4)).replace(day=1)
    return month_start, datetime.combine(next_month, time.min, UTC)


class BillingService:
    def __init__(self, settings: Settings, client: httpx.AsyncClient) -> None:
        self._settings = settings
        self._client = client

    def _database_url(self) -> str:
        if self._settings.database_url is None:
            raise BillingConfigurationError("Billing storage is not available.")
        return self._settings.database_url

    @staticmethod
    async def _set_user_context(connection: AsyncConnection, user_id: UUID) -> None:
        await connection.execute("SELECT set_config('app.user_id', %s, true)", (str(user_id),))

    @staticmethod
    async def _set_system_context(connection: AsyncConnection) -> None:
        await connection.execute("SELECT set_config('app.is_system', 'true', true)")

    def _provider_credentials(self) -> tuple[str, str]:
        if self._settings.razorpay_key_id is None or self._settings.razorpay_key_secret is None:
            raise BillingConfigurationError("Online payments are not available right now.")
        return self._settings.razorpay_key_id, self._settings.razorpay_key_secret.get_secret_value()

    def _plan_id(self, plan_key: BillingPlanKey) -> str | None:
        if plan_key == "pro_monthly":
            return self._settings.razorpay_monthly_plan_id
        return self._settings.razorpay_annual_plan_id

    def _limit(self, feature: BillingFeature, paid: bool) -> int:
        if feature == "discoveries":
            return (
                self._settings.billing_pro_discoveries_per_month
                if paid
                else self._settings.billing_free_discoveries_per_month
            )
        return (
            self._settings.billing_pro_drafts_per_month
            if paid
            else self._settings.billing_free_drafts_per_month
        )

    @staticmethod
    def _is_entitled(row: dict[str, Any] | None, now: datetime) -> bool:
        if row is None:
            return False
        status = row["status"]
        current_end = row["current_end"]
        if status == "active":
            return current_end is None or current_end > now
        return status in {"pending", "halted"} and current_end is not None and current_end > now

    async def get_status(self, user_id: UUID) -> BillingStatusResponse:
        now = datetime.now(UTC)
        month_start, resets_at = _month_bounds(now)
        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
            connection.cursor(row_factory=dict_row) as cursor,
        ):
            await self._set_user_context(connection, user_id)
            await cursor.execute(
                "SELECT plan_key, status, current_end, cancel_at_period_end "
                "FROM billing_subscription WHERE user_id = %s "
                "ORDER BY created_at DESC LIMIT 1",
                (user_id,),
            )
            subscription_row = await cursor.fetchone()
            await cursor.execute(
                "SELECT feature, count(*) AS used FROM billing_usage_event "
                "WHERE user_id = %s AND period_start = %s "
                "AND status IN ('reserved', 'consumed') GROUP BY feature",
                (user_id, month_start),
            )
            usage_rows = await cursor.fetchall()

        entitled = self._is_entitled(subscription_row, now)
        has_subscription = (
            subscription_row is not None and subscription_row["status"] in _CURRENT_STATUSES
        )
        plan_key: Literal["free", "pro_monthly", "pro_annual"] = (
            cast(Literal["pro_monthly", "pro_annual"], subscription_row["plan_key"])
            if has_subscription and subscription_row is not None
            else "free"
        )
        limits = {
            "discoveries": self._limit("discoveries", entitled),
            "drafts": self._limit("drafts", entitled),
        }
        used = {row["feature"]: int(row["used"]) for row in usage_rows}
        usage = [
            BillingUsage(
                feature="discoveries",
                label="Contact discoveries",
                used=used.get("discoveries", 0),
                limit=limits["discoveries"],
                period_start=month_start,
                resets_at=resets_at,
            ),
            BillingUsage(
                feature="drafts",
                label="Personalized outreach drafts",
                used=used.get("drafts", 0),
                limit=limits["drafts"],
                period_start=month_start,
                resets_at=resets_at,
            ),
        ]
        subscription_status: BillingAccountStatus
        if subscription_row is None:
            subscription_status = BillingAccountStatus(plan_key="free", status="free")
        else:
            status = cast(BillingStatus, subscription_row["status"])
            subscription_status = BillingAccountStatus(
                plan_key=plan_key,
                paid_access=entitled,
                status=status,
                current_period_end=subscription_row["current_end"],
                cancel_at_period_end=subscription_row["cancel_at_period_end"],
            )

        key_available = (
            self._settings.razorpay_key_id is not None
            and self._settings.razorpay_key_secret is not None
        )
        webhook_available = self._settings.razorpay_webhook_secret is not None
        payments_available = key_available and webhook_available
        plans = [
            BillingPlan(
                key="free",
                name="Free",
                interval="free",
                amount_paise=0,
                available=True,
                features=[
                    (
                        f"{self._settings.billing_free_discoveries_per_month} "
                        "contact discoveries / month"
                    ),
                    f"{self._settings.billing_free_drafts_per_month} personalized drafts / month",
                    "Candidate profile and resume analysis",
                ],
            ),
            BillingPlan(
                key="pro_monthly",
                name="CareerReach Pro",
                interval="month",
                amount_paise=self._settings.razorpay_monthly_amount_paise,
                available=payments_available and self._plan_id("pro_monthly") is not None,
                features=[
                    (
                        f"{self._settings.billing_pro_discoveries_per_month} "
                        "contact discoveries / month"
                    ),
                    f"{self._settings.billing_pro_drafts_per_month} personalized drafts / month",
                    "Gmail reply tracking and approval-based campaigns",
                ],
            ),
            BillingPlan(
                key="pro_annual",
                name="CareerReach Pro",
                interval="year",
                amount_paise=self._settings.razorpay_annual_amount_paise,
                available=payments_available and self._plan_id("pro_annual") is not None,
                features=[
                    (
                        f"{self._settings.billing_pro_discoveries_per_month} "
                        "contact discoveries / month"
                    ),
                    f"{self._settings.billing_pro_drafts_per_month} personalized drafts / month",
                    "Gmail reply tracking and approval-based campaigns",
                ],
            ),
        ]
        return BillingStatusResponse(
            plans=plans,
            subscription=subscription_status,
            usage=usage,
        )

    @asynccontextmanager
    async def track_usage(
        self, user_id: UUID, feature: BillingFeature
    ) -> AsyncGenerator[None, None]:
        reservation_id = await self._reserve_usage(user_id, feature)
        try:
            yield
        except BaseException:
            await self._finish_usage(user_id, reservation_id, consumed=False)
            raise
        else:
            await self._finish_usage(user_id, reservation_id, consumed=True)

    async def _reserve_usage(self, user_id: UUID, feature: BillingFeature) -> UUID:
        now = datetime.now(UTC)
        month_start, _ = _month_bounds(now)
        reservation_id = uuid4()
        lock_key = f"careerreach-billing:{user_id}:{feature}:{month_start.isoformat()}"
        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
            connection.cursor(row_factory=dict_row) as cursor,
        ):
            await self._set_user_context(connection, user_id)
            await cursor.execute(
                "SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (lock_key,)
            )
            await cursor.execute(
                "SELECT status, current_end FROM billing_subscription "
                "WHERE user_id = %s ORDER BY created_at DESC LIMIT 1",
                (user_id,),
            )
            subscription_row = await cursor.fetchone()
            paid = self._is_entitled(subscription_row, now)
            limit = self._limit(feature, paid)
            await cursor.execute(
                "DELETE FROM billing_usage_event WHERE user_id = %s AND feature = %s "
                "AND period_start = %s AND status = 'reserved' AND reserved_until <= now()",
                (user_id, feature, month_start),
            )
            await cursor.execute(
                "SELECT count(*) AS used FROM billing_usage_event "
                "WHERE user_id = %s AND feature = %s AND period_start = %s "
                "AND status IN ('reserved', 'consumed')",
                (user_id, feature, month_start),
            )
            usage_row = await cursor.fetchone()
            if usage_row is None:
                raise RuntimeError("Billing usage count did not return a result.")
            if int(usage_row["used"]) >= limit:
                raise BillingLimitReached(feature, limit)
            await cursor.execute(
                "INSERT INTO billing_usage_event "
                "(id, user_id, feature, period_start, status, reserved_until) "
                "VALUES (%s, %s, %s, %s, 'reserved', now() + interval '1 hour')",
                (reservation_id, user_id, feature, month_start),
            )
        return reservation_id

    async def _finish_usage(self, user_id: UUID, reservation_id: UUID, *, consumed: bool) -> None:
        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
        ):
            await self._set_user_context(connection, user_id)
            if consumed:
                cursor = await connection.execute(
                    "UPDATE billing_usage_event SET status = 'consumed', reserved_until = NULL "
                    "WHERE id = %s AND status = 'reserved'",
                    (reservation_id,),
                )
                if cursor.rowcount != 1:
                    raise RuntimeError("Billing usage reservation could not be completed.")
            else:
                await connection.execute(
                    "DELETE FROM billing_usage_event WHERE id = %s AND status = 'reserved'",
                    (reservation_id,),
                )

    async def create_subscription(
        self, user_id: UUID, email: str, plan_key: BillingPlanKey
    ) -> BillingCheckoutSession:
        key_id, key_secret = self._provider_credentials()
        if self._settings.razorpay_webhook_secret is None:
            raise BillingConfigurationError("Online payments are not available right now.")
        plan_id = self._plan_id(plan_key)
        if plan_id is None:
            raise BillingConfigurationError("This payment option is not available right now.")
        expected_amount = (
            self._settings.razorpay_monthly_amount_paise
            if plan_key == "pro_monthly"
            else self._settings.razorpay_annual_amount_paise
        )
        expected_period: Literal["monthly", "yearly"] = (
            "monthly" if plan_key == "pro_monthly" else "yearly"
        )
        try:
            plan_response = await self._client.get(
                f"https://api.razorpay.com/v1/plans/{quote(plan_id, safe='')}",
                auth=(key_id, key_secret),
            )
            plan_response.raise_for_status()
            provider_plan = plan_response.json()
        except httpx.HTTPError as exc:
            raise BillingProviderError("Could not verify the selected payment option.") from exc
        except (ValueError, json.JSONDecodeError) as exc:
            raise BillingProviderError(
                "The payment provider returned an invalid response."
            ) from exc
        if not _provider_plan_matches(
            provider_plan, amount_paise=expected_amount, period=expected_period
        ):
            raise BillingConfigurationError("This payment option is not available right now.")

        local_id = uuid4()
        lock_key = f"careerreach-subscription:{user_id}"
        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
            connection.cursor(row_factory=dict_row) as cursor,
        ):
            await self._set_user_context(connection, user_id)
            await cursor.execute(
                "SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (lock_key,)
            )
            await cursor.execute(
                "SELECT id, plan_key, provider_subscription_id, status, created_at "
                "FROM billing_subscription WHERE user_id = %s "
                "AND status IN ('creating', 'created', 'authenticated', 'active', 'pending', "
                "'halted', 'paused') "
                "ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
                (user_id,),
            )
            existing = await cursor.fetchone()
            if existing is not None:
                status = existing["status"]
                if status == "creating" and existing["created_at"] < datetime.now(UTC) - timedelta(
                    minutes=10
                ):
                    await cursor.execute(
                        "UPDATE billing_subscription SET status = 'failed', updated_at = now() "
                        "WHERE id = %s",
                        (existing["id"],),
                    )
                elif (
                    status == "created"
                    and existing["plan_key"] == plan_key
                    and existing["provider_subscription_id"] is not None
                ):
                    return BillingCheckoutSession(
                        provider_subscription_id=existing["provider_subscription_id"],
                        key_id=key_id,
                        plan_key=plan_key,
                        plan_name=_PLAN_NAMES[plan_key],
                        email=email,
                    )
                else:
                    raise BillingSubscriptionConflict(
                        "A subscription is already active or being processed."
                    )
            await cursor.execute(
                "INSERT INTO billing_subscription (id, user_id, plan_key, status) "
                "VALUES (%s, %s, %s, 'creating')",
                (local_id, user_id, plan_key),
            )

        total_count = 120 if plan_key == "pro_monthly" else 10
        try:
            response = await self._client.post(
                "https://api.razorpay.com/v1/subscriptions",
                auth=(key_id, key_secret),
                json={
                    "plan_id": plan_id,
                    "quantity": 1,
                    "total_count": total_count,
                    "customer_notify": False,
                    "notes": {
                        "careerreach_user_id": str(user_id),
                        "careerreach_subscription_id": str(local_id),
                    },
                },
            )
            response.raise_for_status()
            payload = _as_mapping(response.json())
            if payload is None:
                raise BillingProviderError("The payment provider returned an invalid response.")
            provider_id = payload.get("id")
            provider_status = payload.get("status", "created")
            if (
                not isinstance(provider_id, str)
                or not provider_id
                or not isinstance(provider_status, str)
                or provider_status not in _PROVIDER_STATUSES
            ):
                raise BillingProviderError("The payment provider returned an invalid subscription.")
        except httpx.HTTPError as exc:
            await self._mark_creation_failed(user_id, local_id)
            raise BillingProviderError("Could not start checkout. Please try again later.") from exc
        except BillingProviderError:
            await self._mark_creation_failed(user_id, local_id)
            raise
        except (ValueError, json.JSONDecodeError) as exc:
            await self._mark_creation_failed(user_id, local_id)
            raise BillingProviderError(
                "The payment provider returned an invalid response."
            ) from exc

        provider_created_at = _utc_datetime(payload.get("created_at"))
        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
        ):
            await self._set_user_context(connection, user_id)
            await connection.execute(
                "UPDATE billing_subscription SET provider_subscription_id = %s, status = %s, "
                "provider_updated_at = %s, updated_at = now() WHERE id = %s",
                (provider_id, provider_status, provider_created_at, local_id),
            )
        return BillingCheckoutSession(
            provider_subscription_id=provider_id,
            key_id=key_id,
            plan_key=plan_key,
            plan_name=_PLAN_NAMES[plan_key],
            email=email,
        )

    async def _mark_creation_failed(self, user_id: UUID, local_id: UUID) -> None:
        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
        ):
            await self._set_user_context(connection, user_id)
            await connection.execute(
                "UPDATE billing_subscription SET status = 'failed', updated_at = now() "
                "WHERE id = %s AND status = 'creating'",
                (local_id,),
            )

    async def verify_checkout(
        self, user_id: UUID, provider_subscription_id: str, payment_id: str, signature: str
    ) -> None:
        _, key_secret = self._provider_credentials()
        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
            connection.cursor(row_factory=dict_row) as cursor,
        ):
            await self._set_user_context(connection, user_id)
            await cursor.execute(
                "SELECT provider_subscription_id FROM billing_subscription "
                "WHERE user_id = %s AND provider_subscription_id = %s",
                (user_id, provider_subscription_id),
            )
            row = await cursor.fetchone()
        if row is None:
            raise BillingSubscriptionNotFound("The subscription was not found.")
        signed_message = f"{payment_id}|{row['provider_subscription_id']}".encode()
        if not verify_hmac_sha256(key_secret, signed_message, signature):
            raise BillingSignatureError("Payment verification failed. Please contact support.")
        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
        ):
            await self._set_user_context(connection, user_id)
            await connection.execute(
                "UPDATE billing_subscription SET "
                "status = CASE WHEN status = 'created' THEN 'authenticated' ELSE status END, "
                "last_payment_id = %s, updated_at = now() "
                "WHERE user_id = %s AND provider_subscription_id = %s",
                (payment_id, user_id, provider_subscription_id),
            )

    async def cancel_subscription(self, user_id: UUID) -> None:
        await self._cancel_subscription(user_id, immediate=False)

    async def cancel_for_account_deletion(self, user_id: UUID) -> None:
        await self._cancel_subscription(user_id, immediate=True, missing_ok=True)

    async def _cancel_subscription(
        self, user_id: UUID, *, immediate: bool, missing_ok: bool = False
    ) -> None:
        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
            connection.cursor(row_factory=dict_row) as cursor,
        ):
            await self._set_user_context(connection, user_id)
            await cursor.execute(
                "SELECT id, provider_subscription_id FROM billing_subscription "
                "WHERE user_id = %s AND status IN "
                "('created', 'authenticated', 'active', 'pending', 'halted', 'paused') "
                "ORDER BY created_at DESC LIMIT 1",
                (user_id,),
            )
            row = await cursor.fetchone()
        if row is None:
            if missing_ok:
                return
            raise BillingSubscriptionNotFound("There is no current subscription to cancel.")
        provider_id = row["provider_subscription_id"]
        if provider_id is None:
            if missing_ok:
                raise BillingProviderError(
                    "The pending payment could not be cancelled. Please try again later."
                )
            raise BillingSubscriptionConflict("The subscription is still being set up.")

        key_id, key_secret = self._provider_credentials()
        try:
            response = await self._client.post(
                f"https://api.razorpay.com/v1/subscriptions/{provider_id}/cancel",
                auth=(key_id, key_secret),
                json={"cancel_at_cycle_end": not immediate},
            )
            response.raise_for_status()
            payload = _as_mapping(response.json())
            if payload is None or payload.get("id") != provider_id:
                raise BillingProviderError("The payment provider returned an invalid response.")
            status = payload.get("status")
            if not isinstance(status, str) or status not in _PROVIDER_STATUSES:
                raise BillingProviderError("The payment provider returned an invalid subscription.")
        except httpx.HTTPError as exc:
            raise BillingProviderError(
                "Could not update the subscription. Please try again later."
            ) from exc
        except (ValueError, json.JSONDecodeError) as exc:
            raise BillingProviderError(
                "The payment provider returned an invalid response."
            ) from exc

        current_start = _utc_datetime(payload.get("current_start"))
        current_end = _utc_datetime(payload.get("current_end"))
        provider_updated_at = _utc_datetime(payload.get("updated_at"))
        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
        ):
            await self._set_user_context(connection, user_id)
            await connection.execute(
                "UPDATE billing_subscription SET status = %s, "
                "current_start = COALESCE(%s, current_start), "
                "current_end = COALESCE(%s, current_end), "
                "cancel_at_period_end = %s, "
                "provider_updated_at = COALESCE(%s, provider_updated_at), "
                "updated_at = now() WHERE id = %s",
                (
                    status,
                    current_start,
                    current_end,
                    not immediate and status != "cancelled",
                    provider_updated_at,
                    row["id"],
                ),
            )

    async def process_webhook(
        self, body: bytes, signature: str | None, event_id: str | None
    ) -> Literal["processed", "duplicate", "ignored"]:
        if self._settings.razorpay_webhook_secret is None:
            raise BillingConfigurationError("Payment notifications are not configured.")
        if signature is None or not verify_hmac_sha256(
            self._settings.razorpay_webhook_secret.get_secret_value(), body, signature
        ):
            raise BillingSignatureError("Webhook signature is invalid.")
        if event_id is None or not event_id.strip() or len(event_id) > 255:
            raise BillingSignatureError("Webhook event ID is missing or invalid.")
        try:
            payload = _as_mapping(json.loads(body))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise BillingSignatureError("Webhook payload is invalid.") from exc
        if payload is None or not isinstance(payload.get("event"), str):
            raise BillingSignatureError("Webhook payload is invalid.")

        event_type = cast(str, payload["event"])
        event_payload = _as_mapping(payload.get("payload"))
        subscription_payload = (
            _as_mapping(event_payload.get("subscription")) if event_payload is not None else None
        )
        entity = (
            _as_mapping(subscription_payload.get("entity"))
            if subscription_payload is not None
            else None
        )
        if event_type not in _SUBSCRIPTION_EVENTS or entity is None:
            async with (
                await AsyncConnection.connect(self._database_url()) as connection,
                connection.transaction(),
            ):
                await self._set_system_context(connection)
                cursor = await connection.execute(
                    "INSERT INTO razorpay_webhook_event (event_id, event_type) "
                    "VALUES (%s, %s) ON CONFLICT (event_id) DO NOTHING RETURNING event_id",
                    (event_id, event_type),
                )
                if await cursor.fetchone() is None:
                    return "duplicate"
            return "ignored"

        provider_id = entity.get("id")
        status = entity.get("status")
        if (
            not isinstance(provider_id, str)
            or not isinstance(status, str)
            or status not in _PROVIDER_STATUSES
        ):
            raise BillingSignatureError("Webhook subscription data is invalid.")
        notes = _as_mapping(entity.get("notes")) or {}
        local_id_value = notes.get("careerreach_subscription_id")
        try:
            local_id = UUID(local_id_value) if isinstance(local_id_value, str) else None
        except ValueError:
            local_id = None
        provider_updated_at = _utc_datetime(entity.get("updated_at")) or _utc_datetime(
            payload.get("created_at")
        )
        current_start = _utc_datetime(entity.get("current_start"))
        current_end = _utc_datetime(entity.get("current_end"))

        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
            connection.cursor(row_factory=dict_row) as cursor,
        ):
            await self._set_system_context(connection)
            await cursor.execute(
                "INSERT INTO razorpay_webhook_event (event_id, event_type) "
                "VALUES (%s, %s) ON CONFLICT (event_id) DO NOTHING RETURNING event_id",
                (event_id, event_type),
            )
            if await cursor.fetchone() is None:
                return "duplicate"
            await cursor.execute(
                "SELECT id, provider_updated_at FROM billing_subscription "
                "WHERE provider_subscription_id = %s OR "
                "(id = %s AND (provider_subscription_id IS NULL OR provider_subscription_id = %s)) "
                "ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
                (provider_id, local_id, provider_id),
            )
            subscription_row = await cursor.fetchone()
            if subscription_row is None:
                return "ignored"
            last_updated = subscription_row["provider_updated_at"]
            if (
                provider_updated_at is not None
                and last_updated is not None
                and (
                    provider_updated_at < last_updated
                    or (
                        provider_updated_at == last_updated
                        and status not in {"cancelled", "completed", "expired"}
                    )
                )
            ):
                return "ignored"
            await cursor.execute(
                "UPDATE billing_subscription SET provider_subscription_id = %s, status = %s, "
                "current_start = COALESCE(%s, current_start), "
                "current_end = COALESCE(%s, current_end), "
                "cancel_at_period_end = CASE WHEN %s = 'cancelled' THEN false "
                "ELSE cancel_at_period_end END, "
                "provider_updated_at = COALESCE(%s, provider_updated_at), updated_at = now() "
                "WHERE id = %s",
                (
                    provider_id,
                    status,
                    current_start,
                    current_end,
                    status,
                    provider_updated_at,
                    subscription_row["id"],
                ),
            )
        return "processed"
