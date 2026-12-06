import asyncio
import os
from collections.abc import Generator
from datetime import UTC, datetime
from uuid import UUID, uuid4

import pytest
from careerreach.config import get_settings
from careerreach.migrations import migrate
from careerreach.opportunity_discovery import (
    OpportunityDiscoveryService,
    OpportunityLeadNotFound,
)
from careerreach.profiles import CandidateProfileService
from careerreach.schemas import CandidateProfileWrite, WebResearchResponse, WebResearchResult
from psycopg import AsyncConnection


class FakeSearchProvider:
    async def search(self, query: str, count: int) -> WebResearchResponse:
        captured_at = datetime.now(UTC)
        result = WebResearchResult(
            id="brave:opportunity-one",
            title="Backend Engineer — Remote",
            url="https://jobs.example.org/backend",
            snippet="Full-time Backend Engineer role in India using Python and PostgreSQL.",
            captured_at=captured_at,
        )
        return WebResearchResponse(query=query, results=[result][:count], captured_at=captured_at)


@pytest.fixture(autouse=True)
def prepare_database(monkeypatch: pytest.MonkeyPatch) -> Generator[None, None, None]:
    database_url = os.environ.get("CAREERREACH_TEST_DATABASE_URL")
    if database_url is None:
        pytest.skip("CAREERREACH_TEST_DATABASE_URL is required for PostgreSQL integration tests.")
    monkeypatch.setenv("CAREERREACH_DATABASE_URL", database_url)
    migration_database_url = os.environ.get("CAREERREACH_MIGRATION_DATABASE_URL") or database_url
    monkeypatch.setenv("CAREERREACH_MIGRATION_DATABASE_URL", migration_database_url)
    get_settings.cache_clear()
    asyncio.run(migrate())
    yield
    get_settings.cache_clear()


async def _create_user(database_url: str) -> UUID:
    user_id = uuid4()
    async with await AsyncConnection.connect(database_url) as connection:
        await connection.execute(
            "INSERT INTO app_user (id,email,password_hash) VALUES (%s,%s,%s)",
            (user_id, f"opportunity-{user_id.hex}@example.org", "integration-test"),
        )
        await connection.commit()
    return user_id


def test_discovered_leads_are_saved_scored_and_tenant_isolated() -> None:
    settings = get_settings()
    profile_service = CandidateProfileService(settings)
    service = OpportunityDiscoveryService(settings, FakeSearchProvider(), profile_service)
    first_user = asyncio.run(_create_user(settings.database_url or ""))
    second_user = asyncio.run(_create_user(settings.database_url or ""))

    asyncio.run(
        profile_service.save(
            first_user,
            CandidateProfileWrite(
                full_name="Candidate One",
                target_titles=["Backend Engineer"],
                target_regions=["India"],
                employment_types=["full_time"],
                workplace_types=["remote"],
                skills=[{"name": "Python"}, {"name": "PostgreSQL"}],
            ),
        )
    )

    leads = asyncio.run(service.discover(first_user))
    assert len(leads) == 1
    assert leads[0].source_domain == "jobs.example.org"
    assert leads[0].status == "new"
    # Exact role, both profile skills, location, workplace, and employment type match.
    assert leads[0].relevance_score == 98
    assert asyncio.run(service.list(second_user)) == []

    asyncio.run(service.update_status(first_user, leads[0].id, "saved"))
    refreshed = asyncio.run(service.discover(first_user))
    assert refreshed[0].status == "saved"
    assert asyncio.run(service.list(second_user)) == []

    asyncio.run(service.update_status(first_user, leads[0].id, "dismissed"))
    assert asyncio.run(service.list(first_user)) == []
    with pytest.raises(OpportunityLeadNotFound):
        asyncio.run(service.update_status(second_user, leads[0].id, "saved"))
