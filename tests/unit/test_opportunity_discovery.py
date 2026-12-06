from datetime import UTC, datetime

from careerreach.opportunity_discovery import (
    _build_search_queries,
    _score_result,
)
from careerreach.schemas import CandidateProfileWrite, WebResearchResult


def test_search_queries_use_candidate_roles_and_search_preferences() -> None:
    profile = CandidateProfileWrite(
        full_name="Candidate One",
        target_titles=["Platform Engineer"],
        target_regions=["Bengaluru"],
        employment_types=["full_time"],
        workplace_types=["remote"],
        skills=[{"name": "Python"}, {"name": "PostgreSQL"}],
    )

    queries = _build_search_queries(profile)

    assert len(queries) == 1
    assert '"Platform Engineer"' in queries[0]
    assert "Bengaluru" in queries[0]
    assert "remote" in queries[0]
    assert "full-time" in queries[0]
    assert "Python" in queries[0]


def test_search_queries_use_headline_when_target_roles_are_empty() -> None:
    profile = CandidateProfileWrite(full_name="Candidate One", headline="Data Analyst")

    assert _build_search_queries(profile) == ['"Data Analyst" job opening careers']


def test_search_queries_do_not_send_custom_job_description_to_provider() -> None:
    profile = CandidateProfileWrite(
        full_name="Candidate One",
        target_titles=["Backend Engineer"],
        target_job_description="A private team-specific description with rare terminology.",
    )

    queries = _build_search_queries(profile)

    assert len(queries) == 1
    assert "private" not in queries[0]
    assert "rare terminology" not in queries[0]


def test_result_score_explains_role_skill_location_and_workplace_fit() -> None:
    profile = CandidateProfileWrite(
        full_name="Candidate One",
        target_titles=["Backend Engineer"],
        target_regions=["Bengaluru"],
        employment_types=["full_time"],
        workplace_types=["remote"],
        skills=[{"name": "Python"}, {"name": "PostgreSQL"}],
    )
    result = WebResearchResult(
        id="brave:job-1",
        title="Backend Engineer (Remote) — Example Careers",
        url="https://jobs.example.org/roles/backend",
        snippet=(
            "Full-time role for a Backend Engineer in Bengaluru. Build services with Python "
            "and PostgreSQL."
        ),
        captured_at=datetime.now(UTC),
    )

    score, reasons = _score_result(profile, result)

    assert score == 98
    assert any("target role" in reason.lower() for reason in reasons)
    assert any("skills" in reason.lower() for reason in reasons)
    assert any("location" in reason.lower() for reason in reasons)
    assert any("remote" in reason.lower() for reason in reasons)
    assert any("full time" in reason.lower() for reason in reasons)


def test_result_score_has_safe_fallback_explanation() -> None:
    profile = CandidateProfileWrite(full_name="Candidate One", target_titles=["Product Manager"])
    result = WebResearchResult(
        id="brave:job-2",
        title="New opportunity",
        url="https://example.org/jobs/2",
        snippet="View the latest open positions.",
        captured_at=datetime.now(UTC),
    )

    score, reasons = _score_result(profile, result)

    assert score == 20
    assert reasons == ["Returned for your selected role search; confirm details on the source page"]
