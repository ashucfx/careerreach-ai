import asyncio
import os
from collections.abc import Generator
from datetime import UTC, datetime
from uuid import uuid4

import pytest
from careerreach.billing import _month_bounds
from careerreach.config import get_settings
from careerreach.main import app
from careerreach.migrations import migrate
from fastapi.testclient import TestClient
from psycopg import AsyncConnection


@pytest.fixture(autouse=True)
def prepare_database(monkeypatch: pytest.MonkeyPatch) -> Generator[None, None, None]:
    database_url = os.environ.get("CAREERREACH_TEST_DATABASE_URL")
    if database_url is None:
        pytest.skip("CAREERREACH_TEST_DATABASE_URL is required for PostgreSQL integration tests.")
    monkeypatch.setenv("CAREERREACH_DATABASE_URL", database_url)
    get_settings.cache_clear()
    asyncio.run(migrate())
    yield
    get_settings.cache_clear()


def _create_account(client: TestClient) -> tuple[str, str]:
    email = f"billing-{uuid4().hex}@example.org"
    password = "a-long-test-password-ensuring-strength"
    registration = client.post("/api/v1/auth/register", json={"email": email, "password": password})
    assert registration.status_code == 201
    session = client.post("/api/v1/auth/token", json={"email": email, "password": password})
    assert session.status_code == 200
    return registration.json()["id"], session.json()["access_token"]


def test_billing_usage_is_isolated_by_candidate() -> None:
    with TestClient(app) as client:
        first_user_id, first_token = _create_account(client)
        second_user_id, second_token = _create_account(client)
        period_start, _ = _month_bounds(datetime.now(UTC))
        admin_database_url = os.environ.get("CAREERREACH_MIGRATION_DATABASE_URL")
        if admin_database_url is None:
            pytest.skip("CAREERREACH_MIGRATION_DATABASE_URL is required to seed billing rows.")

        async def seed_usage() -> None:
            async with (
                await AsyncConnection.connect(admin_database_url) as connection,
                connection.transaction(),
            ):
                await connection.execute(
                    "INSERT INTO billing_usage_event "
                    "(id, user_id, feature, period_start, status) "
                    "VALUES (%s, %s, 'drafts', %s, 'consumed')",
                    (uuid4(), first_user_id, period_start),
                )

        asyncio.run(seed_usage())
        first_status = client.get(
            "/api/v1/billing", headers={"Authorization": f"Bearer {first_token}"}
        )
        second_status = client.get(
            "/api/v1/billing", headers={"Authorization": f"Bearer {second_token}"}
        )

        assert first_status.status_code == 200
        assert second_status.status_code == 200
        first_usage = {item["feature"]: item["used"] for item in first_status.json()["usage"]}
        second_usage = {item["feature"]: item["used"] for item in second_status.json()["usage"]}
        assert first_usage["drafts"] == 1
        assert second_usage["drafts"] == 0
