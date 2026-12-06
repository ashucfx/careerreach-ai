from __future__ import annotations

import re
from collections.abc import Sequence
from typing import Protocol
from urllib.parse import urlsplit
from uuid import UUID, uuid4

from psycopg import AsyncConnection
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from .config import Settings
from .profiles import CandidateProfileService
from .schemas import CandidateJobLead, WebResearchResult
from .web_research import BraveSearchProvider

_WORD_PATTERN = re.compile(r"[a-z0-9+#.]{2,}", re.IGNORECASE)
_STOP_WORDS = {
    "and",
    "the",
    "for",
    "with",
    "from",
    "that",
    "this",
    "your",
    "you",
    "are",
    "job",
    "jobs",
    "role",
    "roles",
    "work",
    "team",
    "our",
    "will",
    "have",
    "has",
    "senior",
    "staff",
    "lead",
    "engineer",
    "engineering",
    "developer",
    "remote",
}


class OpportunityProfileRequired(ValueError):
    pass


class OpportunityPreferencesRequired(ValueError):
    pass


class OpportunityLeadNotFound(LookupError):
    pass


class _SkillLike(Protocol):
    name: str


class _SearchProfile(Protocol):
    @property
    def target_titles(self) -> Sequence[str]: ...

    @property
    def headline(self) -> str | None: ...

    @property
    def target_locations(self) -> Sequence[str]: ...

    @property
    def target_regions(self) -> Sequence[str]: ...

    @property
    def employment_types(self) -> Sequence[str]: ...

    @property
    def workplace_types(self) -> Sequence[str]: ...

    @property
    def skills(self) -> Sequence[_SkillLike]: ...


class OpportunityDiscoveryService:
    def __init__(
        self,
        settings: Settings,
        search_provider: BraveSearchProvider,
        profile_service: CandidateProfileService,
    ) -> None:
        self._settings = settings
        self._search = search_provider
        self._profiles = profile_service

    def _database_url(self) -> str:
        if self._settings.database_url is None:
            raise RuntimeError("Set CAREERREACH_DATABASE_URL to use opportunity discovery.")
        return self._settings.database_url

    async def discover(self, user_id: UUID) -> list[CandidateJobLead]:
        profile = await self._profiles.get(user_id)
        if profile is None:
            raise OpportunityProfileRequired("Complete your candidate profile first.")
        queries = _build_search_queries(profile)
        if not queries:
            raise OpportunityPreferencesRequired(
                "Add at least one target role or headline to your profile before searching."
            )

        results: dict[str, tuple[WebResearchResult, str, int, list[str]]] = {}
        for query in queries:
            response = await self._search.search(query, count=10)
            for result in response.results:
                score, reasons = _score_result(profile, result)
                current = results.get(result.id)
                if current is None or score > current[2]:
                    results[result.id] = (result, query, score, reasons)

        ordered = sorted(results.values(), key=lambda item: (-item[2], item[0].title.casefold()))[
            :30
        ]
        if ordered:
            async with (
                await AsyncConnection.connect(self._database_url()) as connection,
                connection.transaction(),
            ):
                await self._set_tenant(connection, user_id)
                async with connection.cursor() as cursor:
                    await cursor.executemany(
                        "INSERT INTO candidate_job_lead "
                        "(id,user_id,source_id,title,source_url,source_domain,snippet,search_query,"
                        "captured_at,relevance_score,match_reasons) "
                        "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) "
                        "ON CONFLICT (user_id,source_id) DO UPDATE SET "
                        "title=EXCLUDED.title,source_url=EXCLUDED.source_url,"
                        "source_domain=EXCLUDED.source_domain,snippet=EXCLUDED.snippet,"
                        "search_query=EXCLUDED.search_query,captured_at=EXCLUDED.captured_at,"
                        "relevance_score=EXCLUDED.relevance_score,"
                        "match_reasons=EXCLUDED.match_reasons,updated_at=now()",
                        [
                            (
                                uuid4(),
                                user_id,
                                result.id,
                                result.title,
                                result.url,
                                _domain(result.url),
                                result.snippet,
                                query,
                                result.captured_at,
                                score,
                                Jsonb(reasons),
                            )
                            for result, query, score, reasons in ordered
                        ],
                    )
        return await self.list(user_id)

    async def list(self, user_id: UUID) -> list[CandidateJobLead]:
        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
        ):
            await self._set_tenant(connection, user_id)
            async with connection.cursor(row_factory=dict_row) as cursor:
                await cursor.execute(
                    "SELECT id,title,source_url,source_domain,snippet,search_query,captured_at,"
                    "relevance_score,match_reasons,status,created_at,updated_at "
                    "FROM candidate_job_lead WHERE user_id=%s AND status <> 'dismissed' "
                    "ORDER BY CASE status WHEN 'saved' THEN 0 ELSE 1 END, "
                    "relevance_score DESC, captured_at DESC LIMIT 100",
                    (user_id,),
                )
                rows = await cursor.fetchall()
        return [CandidateJobLead.model_validate(row) for row in rows]

    async def update_status(self, user_id: UUID, lead_id: UUID, status: str) -> None:
        async with (
            await AsyncConnection.connect(self._database_url()) as connection,
            connection.transaction(),
        ):
            await self._set_tenant(connection, user_id)
            cursor = await connection.execute(
                "UPDATE candidate_job_lead SET status=%s,updated_at=now() "
                "WHERE id=%s AND user_id=%s RETURNING id",
                (status, lead_id, user_id),
            )
            if await cursor.fetchone() is None:
                raise OpportunityLeadNotFound("Opportunity lead was not found.")

    async def _set_tenant(self, connection: AsyncConnection, user_id: UUID) -> None:
        await connection.execute("SELECT set_config('app.user_id', %s, true)", (str(user_id),))


def _build_search_queries(profile: _SearchProfile) -> list[str]:
    roles = profile.target_titles[:3] or ([profile.headline] if profile.headline else [])
    if not roles:
        return []
    skills = [skill.name for skill in profile.skills[:5]]
    locations = [*profile.target_locations[:2], *profile.target_regions[:2]]
    workplace = {
        "remote": "remote",
        "hybrid": "hybrid",
        "on_site": "on-site",
    }
    employment = {
        "full_time": "full-time",
        "part_time": "part-time",
        "contract": "contract",
        "internship": "internship",
    }
    preferences = [
        *(workplace[item] for item in profile.workplace_types),
        *(employment[item] for item in profile.employment_types),
    ]
    suffix = " ".join([*locations, *preferences, *skills[:3], "job opening careers"])
    queries = [f'"{role}" {suffix}'.strip()[:500] for role in roles]
    return list(dict.fromkeys(queries))


def _score_result(profile: _SearchProfile, result: WebResearchResult) -> tuple[int, list[str]]:
    content = f"{result.title} {result.snippet} {result.url}".casefold()
    role_phrases = profile.target_titles or ([profile.headline] if profile.headline else [])
    exact_roles = [role for role in role_phrases if role.casefold() in content]
    role_terms = set(_tokens(" ".join(role_phrases)))
    content_terms = set(_tokens(content))
    role_overlap = len(role_terms & content_terms)
    skill_terms = {token for skill in profile.skills for token in _tokens(skill.name)}
    skill_overlap = skill_terms & content_terms
    reasons: list[str] = []
    score = 20
    if exact_roles:
        score += 40
        reasons.append(f"Matches target role: {exact_roles[0]}")
    elif role_overlap:
        score += min(30, role_overlap * 6)
        reasons.append("Role keywords appear in the posting result")
    if skill_overlap:
        score += min(20, len(skill_overlap) * 5)
        reasons.append(f"Related skills mentioned: {', '.join(sorted(skill_overlap)[:3])}")
    for location in [*profile.target_locations, *profile.target_regions]:
        if location.casefold() in content:
            score += 10
            reasons.append(f"Mentions your location preference: {location}")
            break
    for workplace in profile.workplace_types:
        label = {"remote": "remote", "hybrid": "hybrid", "on_site": "on-site"}[workplace]
        if label in content:
            score += 10
            reasons.append(f"Mentions your {label} preference")
            break
    employment_terms = {
        "full_time": ("full-time", "full time", "full_time"),
        "part_time": ("part-time", "part time", "part_time"),
        "contract": ("contract", "contractor"),
        "internship": ("internship", "intern"),
    }
    for employment in profile.employment_types:
        if any(term in content for term in employment_terms[employment]):
            score += 8
            reasons.append(f"Mentions your {employment.replace('_', ' ')} preference")
            break
    if not reasons:
        reasons.append("Returned for your selected role search; confirm details on the source page")
    return min(score, 100), reasons


def _tokens(value: str) -> list[str]:
    return [
        token.strip(".")
        for token in _WORD_PATTERN.findall(value.casefold())
        if token.strip(".") not in _STOP_WORDS and not token.strip(".").isdigit()
    ]


def _domain(url: str) -> str:
    parsed = urlsplit(url)
    return (parsed.hostname or "unknown source").removeprefix("www.")[:253]
