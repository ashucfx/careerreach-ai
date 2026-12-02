import pytest
from careerreach.schemas import CandidateProfileWrite
from pydantic import ValidationError


def test_candidate_profile_rejects_duplicate_skills_case_insensitively() -> None:
    with pytest.raises(ValidationError, match="unique by name"):
        CandidateProfileWrite(
            full_name="Candidate One",
            skills=[{"name": "Python"}, {"name": "python"}],
        )


def test_candidate_profile_rejects_inconsistent_experience_dates() -> None:
    with pytest.raises(ValidationError, match="end_date"):
        CandidateProfileWrite(
            full_name="Candidate One",
            experiences=[
                {
                    "employer": "Example Systems",
                    "title": "Backend Engineer",
                    "start_date": "2024-01-01T00:00:00Z",
                    "end_date": "2023-01-01T00:00:00Z",
                }
            ],
        )


def test_candidate_profile_validates_search_preferences() -> None:
    profile = CandidateProfileWrite(
        full_name="Candidate One",
        target_regions=["Germany"],
        employment_types=["full_time"],
        workplace_types=["remote"],
        target_job_description="Build reliable services.",
        github_url="https://github.com/candidate",
    )

    assert profile.target_regions == ["Germany"]
    assert profile.employment_types == ["full_time"]
    assert profile.workplace_types == ["remote"]
    assert str(profile.github_url) == "https://github.com/candidate"

    with pytest.raises(ValidationError):
        CandidateProfileWrite(full_name="Candidate One", employment_types=["temporary"])
