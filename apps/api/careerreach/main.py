from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import Literal, cast
from uuid import UUID, uuid4

import httpx
from fastapi import Depends, FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from psycopg import AsyncConnection
from psycopg import Error as PostgresError
from starlette.middleware.base import RequestResponseEndpoint
from starlette.responses import JSONResponse, Response
from temporalio.client import Client
from temporalio.service import RPCError

from .agents import list_agents
from .auth import (
    AuthConfigurationError,
    AuthenticatedPrincipal,
    AuthService,
    DuplicateUserError,
    InvalidCredentialsError,
    get_current_principal,
)
from .billing import (
    BillingConfigurationError,
    BillingLimitReached,
    BillingProviderError,
    BillingService,
    BillingSignatureError,
    BillingSubscriptionConflict,
    BillingSubscriptionNotFound,
)
from .campaigns import (
    CampaignDraftNotFound,
    CampaignNotFound,
    CampaignService,
    CampaignTransitionInvalid,
    CampaignVersionConflict,
)
from .config import get_settings
from .email_integration import (
    EmailIntegrationNotConfigured,
    EmailIntegrationNotConnected,
    EmailIntegrationProviderError,
    EmailIntegrationService,
    InvalidEmailOAuthState,
)
from .inbox_intelligence import InboxIntelligenceService, InboxMessageNotFound
from .job_intelligence import (
    CompanyEvidenceValidationError,
    CompanyResearchNotFound,
    JobEvidenceValidationError,
    JobIntelligenceService,
    JobNotFound,
    NoResearchSources,
)
from .models import (
    ModelConfigurationError,
    ModelProviderError,
    ModelRouter,
    OpenAICompatibleProvider,
)
from .opportunity_discovery import (
    OpportunityDiscoveryService,
    OpportunityLeadNotFound,
    OpportunityPreferencesRequired,
    OpportunityProfileRequired,
)
from .orchestration import WorkflowOrchestrator, WorkflowValidationError
from .outreach import OutreachContextNotFound, OutreachDraftService, OutreachEvidenceError
from .profiles import CandidateProfileService, ProfileVersionConflict, ProfileVersionRequired
from .recruiter_discovery import (
    DiscoveryEvidenceError,
    ProfileRequired,
    RecruiterDiscoveryService,
)
from .resume_parser import (
    MAX_RESUME_BYTES,
    InvalidResumeDocument,
    ResumeFileTooLarge,
    UnsupportedResumeType,
)
from .resumes import (
    ResumeEvidenceValidationError,
    ResumeNotFound,
    ResumeService,
    ResumeTextTooLongForExtraction,
)
from .schemas import (
    AccessToken,
    AccountExportResponse,
    AgentDescriptor,
    BillingCheckoutSession,
    BillingCheckoutVerificationRequest,
    BillingStatusResponse,
    BillingSubscriptionRequest,
    BillingWebhookResponse,
    Campaign,
    CampaignActionRequest,
    CampaignCreateRequest,
    CampaignSummary,
    CandidateJobLead,
    CandidateJobMatch,
    CandidateProfile,
    CandidateProfileHistory,
    CandidateProfileWrite,
    CompanyResearch,
    CompanyResearchRequest,
    CompanyResearchSummary,
    EmailAuthorizationUrl,
    EmailIntegrationStatus,
    EmailSyncResult,
    InboxFeedback,
    InboxFeedbackRequest,
    InboxSummary,
    JobLeadStatusWrite,
    JobListing,
    JobListingSummary,
    JobSubmission,
    LoginRequest,
    OutreachDraft,
    OutreachDraftRequest,
    RecruiterContact,
    RecruiterDiscoveryRequest,
    RecruiterDiscoveryResponse,
    RecruiterMatchRequest,
    RecruiterMatchResult,
    RegistrationRequest,
    ResearchIntegrationStatus,
    ResumeDocument,
    ResumeDocumentSummary,
    ResumeExtraction,
    SyncedEmailMessage,
    UserIdentity,
    WebResearchResponse,
    WorkflowExecution,
    WorkflowPlan,
    WorkflowPlanRequest,
    WorkflowRunStarted,
    WorkflowRunStatus,
)
from .temporal_workflows import CareerReachWorkflow
from .upload_limits import ResumeUploadLimitMiddleware
from .web_research import BraveSearchProvider, SearchNotConfigured, SearchProviderError

_AUTHENTICATED_PRINCIPAL = Depends(get_current_principal)
_RESUME_FILE_UPLOAD = File(...)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    settings = get_settings()
    client = httpx.AsyncClient()
    provider = OpenAICompatibleProvider(settings, client)
    model_router = ModelRouter(provider)
    search_provider = BraveSearchProvider(settings, client)
    temporal_client = await Client.connect(
        settings.temporal_address,
        namespace=settings.temporal_namespace,
        lazy=True,
    )
    app.state.provider = provider
    app.state.email_integration_service = EmailIntegrationService(settings, client)
    app.state.orchestrator = WorkflowOrchestrator(model_router)
    app.state.auth_service = AuthService(settings)
    app.state.billing_service = BillingService(settings, client)
    app.state.profile_service = CandidateProfileService(settings)
    app.state.resume_service = ResumeService(settings, model_router)
    app.state.search_provider = search_provider
    app.state.opportunity_discovery_service = OpportunityDiscoveryService(
        settings, search_provider, app.state.profile_service
    )
    app.state.job_intelligence_service = JobIntelligenceService(
        settings, model_router, search_provider
    )
    app.state.recruiter_discovery_service = RecruiterDiscoveryService(
        settings,
        model_router,
        search_provider,
        app.state.profile_service,
        app.state.job_intelligence_service,
    )
    app.state.outreach_draft_service = OutreachDraftService(
        settings,
        model_router,
        app.state.profile_service,
        app.state.job_intelligence_service,
        app.state.recruiter_discovery_service,
        app.state.resume_service,
    )
    app.state.campaign_service = CampaignService(settings)
    app.state.inbox_intelligence_service = InboxIntelligenceService(settings, model_router)
    app.state.temporal_client = temporal_client
    yield
    await client.aclose()


app = FastAPI(title="CareerReach AI API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[get_settings().frontend_origin],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["authorization", "content-type"],
)
app.add_middleware(ResumeUploadLimitMiddleware)


@app.exception_handler(RequestValidationError)
async def sanitize_validation_error(
    _request: Request, exception: RequestValidationError
) -> JSONResponse:
    # Validation details can include the submitted value; never echo secrets such as passwords.
    errors = [
        {key: value for key, value in error.items() if key != "input"}
        for error in exception.errors()
    ]
    return JSONResponse(
        status_code=422,
        content=jsonable_encoder({"detail": errors}),
    )


@app.middleware("http")
async def add_security_headers(request: Request, call_next: RequestResponseEndpoint) -> Response:
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response


@app.post("/api/v1/auth/register", response_model=UserIdentity, status_code=201)
async def register(request: RegistrationRequest, web_request: Request) -> UserIdentity:
    service: AuthService = web_request.app.state.auth_service
    try:
        return await service.register(request)
    except DuplicateUserError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except AuthConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The account database is unavailable.") from exc


@app.post("/api/v1/auth/token", response_model=AccessToken)
async def login(request: LoginRequest, web_request: Request) -> AccessToken:
    service: AuthService = web_request.app.state.auth_service
    try:
        return await service.login(request)
    except InvalidCredentialsError as exc:
        raise HTTPException(
            status_code=401, detail=str(exc), headers={"WWW-Authenticate": "Bearer"}
        ) from exc
    except AuthConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The account database is unavailable.") from exc


@app.get("/api/v1/auth/me", response_model=UserIdentity)
async def current_user(
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> UserIdentity:
    return principal.user


@app.post("/api/v1/auth/logout", status_code=204)
async def logout(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> None:
    service: AuthService = web_request.app.state.auth_service
    try:
        await service.revoke(principal)
    except AuthConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The account database is unavailable.") from exc


@app.get("/api/v1/auth/export", response_model=AccountExportResponse)
async def export_account(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> AccountExportResponse:
    profile_service: CandidateProfileService = web_request.app.state.profile_service
    resume_service: ResumeService = web_request.app.state.resume_service
    job_service: JobIntelligenceService = web_request.app.state.job_intelligence_service
    campaign_service: CampaignService = web_request.app.state.campaign_service
    try:
        profile = await profile_service.get(principal.user.id)
        resumes = await resume_service.list(principal.user.id)
        jobs = await job_service.list_jobs(principal.user.id)
        campaigns = await campaign_service.list(principal.user.id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The account database is unavailable.") from exc
    return AccountExportResponse(
        user=principal.user,
        profile=profile,
        resumes=resumes,
        jobs=jobs,
        campaigns=campaigns,
        exported_at=datetime.now(UTC),
    )


@app.delete("/api/v1/auth/account", status_code=204)
async def delete_account(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> None:
    service: AuthService = web_request.app.state.auth_service
    billing_service: BillingService = web_request.app.state.billing_service
    try:
        await billing_service.cancel_for_account_deletion(principal.user.id)
        await service.delete_account(principal)
    except BillingConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except BillingProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except AuthConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The account database is unavailable.") from exc


@app.get("/api/v1/profile", response_model=CandidateProfile)
async def get_profile(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> CandidateProfile:
    service: CandidateProfileService = web_request.app.state.profile_service
    try:
        profile = await service.get(principal.user.id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The profile database is unavailable.") from exc
    if profile is None:
        raise HTTPException(status_code=404, detail="Candidate profile was not found.")
    return profile


@app.put("/api/v1/profile", response_model=CandidateProfile)
async def save_profile(
    profile_request: CandidateProfileWrite,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> CandidateProfile:
    service: CandidateProfileService = web_request.app.state.profile_service
    try:
        return await service.save(principal.user.id, profile_request)
    except ProfileVersionRequired as exc:
        raise HTTPException(status_code=428, detail=str(exc)) from exc
    except ProfileVersionConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The profile database is unavailable.") from exc


@app.get("/api/v1/profile/history", response_model=list[CandidateProfileHistory])
async def profile_history(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> list[CandidateProfileHistory]:
    service: CandidateProfileService = web_request.app.state.profile_service
    try:
        return await service.history(principal.user.id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The profile database is unavailable.") from exc


@app.delete("/api/v1/profile", status_code=204)
async def delete_profile(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> None:
    service: CandidateProfileService = web_request.app.state.profile_service
    try:
        await service.delete(principal.user.id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The profile database is unavailable.") from exc


@app.post("/api/v1/resumes", response_model=ResumeDocument, status_code=201)
async def upload_resume(
    web_request: Request,
    file: UploadFile = _RESUME_FILE_UPLOAD,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> ResumeDocument:
    try:
        payload = await file.read(MAX_RESUME_BYTES + 1)
    finally:
        await file.close()
    if len(payload) > MAX_RESUME_BYTES:
        raise HTTPException(status_code=413, detail="Resume files must be 5 MiB or smaller.")
    service: ResumeService = web_request.app.state.resume_service
    try:
        return await service.ingest(
            principal.user.id,
            file.filename or "",
            file.content_type or "application/octet-stream",
            payload,
        )
    except UnsupportedResumeType as exc:
        raise HTTPException(status_code=415, detail=str(exc)) from exc
    except InvalidResumeDocument as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ResumeFileTooLarge as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The resume database is unavailable.") from exc


@app.get("/api/v1/resumes", response_model=list[ResumeDocumentSummary])
async def list_resumes(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> list[ResumeDocumentSummary]:
    service: ResumeService = web_request.app.state.resume_service
    try:
        return await service.list(principal.user.id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The resume database is unavailable.") from exc


@app.get("/api/v1/resumes/{resume_id}", response_model=ResumeDocument)
async def get_resume(
    resume_id: UUID,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> ResumeDocument:
    service: ResumeService = web_request.app.state.resume_service
    try:
        document = await service.get(principal.user.id, resume_id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The resume database is unavailable.") from exc
    if document is None:
        raise HTTPException(status_code=404, detail="Resume document was not found.")
    return document


@app.post("/api/v1/resumes/{resume_id}/extract", response_model=ResumeDocument)
async def extract_resume(
    resume_id: UUID,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> ResumeDocument:
    service: ResumeService = web_request.app.state.resume_service
    try:
        return await service.extract(principal.user.id, resume_id)
    except ResumeNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ResumeEvidenceValidationError as exc:
        raise HTTPException(
            status_code=502, detail="Resume extraction failed evidence validation."
        ) from exc
    except ResumeTextTooLongForExtraction as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ModelConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ModelProviderError as exc:
        raise HTTPException(
            status_code=502, detail="The resume extraction model request failed."
        ) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The resume database is unavailable.") from exc


@app.put("/api/v1/resumes/{resume_id}/extraction", response_model=ResumeDocument)
async def update_resume_extraction(
    resume_id: UUID,
    extraction: ResumeExtraction,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> ResumeDocument:
    service: ResumeService = web_request.app.state.resume_service
    try:
        return await service.save_reviewed_extraction(principal.user.id, resume_id, extraction)
    except ResumeNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The resume database is unavailable.") from exc


@app.delete("/api/v1/resumes/{resume_id}", status_code=204)
async def delete_resume(
    resume_id: UUID,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> None:
    service: ResumeService = web_request.app.state.resume_service
    try:
        await service.delete(principal.user.id, resume_id)
    except ResumeNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The resume database is unavailable.") from exc


@app.get("/api/v1/billing", response_model=BillingStatusResponse)
async def get_billing_status(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> BillingStatusResponse:
    service: BillingService = web_request.app.state.billing_service
    try:
        return await service.get_status(principal.user.id)
    except BillingConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="Billing information is unavailable.") from exc


@app.post(
    "/api/v1/billing/subscriptions",
    response_model=BillingCheckoutSession,
    status_code=201,
)
async def create_billing_subscription(
    request: BillingSubscriptionRequest,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> BillingCheckoutSession:
    service: BillingService = web_request.app.state.billing_service
    try:
        return await service.create_subscription(
            principal.user.id, str(principal.user.email), request.plan_key
        )
    except BillingConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except BillingSubscriptionConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except BillingProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="Could not start checkout.") from exc


@app.post("/api/v1/billing/verify", status_code=204)
async def verify_billing_checkout(
    request: BillingCheckoutVerificationRequest,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> None:
    service: BillingService = web_request.app.state.billing_service
    try:
        await service.verify_checkout(
            principal.user.id,
            request.provider_subscription_id,
            request.payment_id,
            request.signature,
        )
    except BillingConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except BillingSignatureError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except BillingSubscriptionNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="Could not verify the payment.") from exc


@app.post("/api/v1/billing/cancel", status_code=204)
async def cancel_billing_subscription(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> None:
    service: BillingService = web_request.app.state.billing_service
    try:
        await service.cancel_subscription(principal.user.id)
    except BillingConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except BillingSubscriptionConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except BillingSubscriptionNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except BillingProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="Could not update the subscription.") from exc


@app.post("/api/v1/webhooks/razorpay", response_model=BillingWebhookResponse)
async def razorpay_webhook(web_request: Request) -> BillingWebhookResponse:
    body = await web_request.body()
    if len(body) > 1_000_000:
        raise HTTPException(status_code=413, detail="Webhook payload is too large.")
    service: BillingService = web_request.app.state.billing_service
    try:
        result = await service.process_webhook(
            body,
            web_request.headers.get("x-razorpay-signature"),
            web_request.headers.get("x-razorpay-event-id"),
        )
        return BillingWebhookResponse(status=result)
    except BillingConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except BillingSignatureError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="Could not process the payment event.") from exc


@app.get("/api/v1/integrations", response_model=list[ResearchIntegrationStatus])
async def integrations(
    web_request: Request,
    _principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> list[ResearchIntegrationStatus]:
    provider: BraveSearchProvider = web_request.app.state.search_provider
    configured = provider.configured
    return [
        ResearchIntegrationStatus(
            configured=configured,
            connected=False if not configured else None,
            message=(
                "Opportunity research is not available right now."
                if not configured
                else "Opportunity research is ready."
            ),
        )
    ]


@app.post("/api/v1/outreach/drafts", response_model=OutreachDraft, status_code=201)
async def create_outreach_draft(
    request: OutreachDraftRequest,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> OutreachDraft:
    service: OutreachDraftService = web_request.app.state.outreach_draft_service
    billing_service: BillingService = web_request.app.state.billing_service
    try:
        async with billing_service.track_usage(principal.user.id, "drafts"):
            return await service.create(principal.user.id, request)
    except BillingLimitReached as exc:
        raise HTTPException(status_code=402, detail=str(exc)) from exc
    except BillingConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (OutreachContextNotFound, JobNotFound) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ProfileRequired as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except OutreachEvidenceError as exc:
        raise HTTPException(
            status_code=502, detail="Outreach draft failed evidence validation."
        ) from exc
    except ModelConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ModelProviderError as exc:
        raise HTTPException(status_code=502, detail="The outreach model request failed.") from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The outreach database is unavailable."
        ) from exc


@app.post("/api/v1/campaigns", response_model=Campaign, status_code=201)
async def create_campaign(
    request: CampaignCreateRequest,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> Campaign:
    service: CampaignService = web_request.app.state.campaign_service
    try:
        return await service.create(principal.user.id, request)
    except CampaignDraftNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The campaign database is unavailable."
        ) from exc


@app.get("/api/v1/campaigns", response_model=list[CampaignSummary])
async def list_campaigns(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> list[CampaignSummary]:
    service: CampaignService = web_request.app.state.campaign_service
    try:
        return await service.list(principal.user.id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The campaign database is unavailable."
        ) from exc


@app.get("/api/v1/campaigns/{campaign_id}", response_model=Campaign)
async def get_campaign(
    campaign_id: UUID,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> Campaign:
    service: CampaignService = web_request.app.state.campaign_service
    try:
        return await service.get(principal.user.id, campaign_id)
    except CampaignNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The campaign database is unavailable."
        ) from exc


@app.post("/api/v1/campaigns/{campaign_id}/transition", response_model=Campaign)
async def transition_campaign(
    campaign_id: UUID,
    request: CampaignActionRequest,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> Campaign:
    service: CampaignService = web_request.app.state.campaign_service
    action = request.action
    try:
        if action == "submit":
            return await service.submit_for_approval(principal.user.id, campaign_id, request)
        if action == "approve":
            return await service.approve(principal.user.id, campaign_id, request)
        if action == "reject":
            return await service.reject(principal.user.id, campaign_id, request)
        if action == "pause":
            return await service.pause(principal.user.id, campaign_id, request)
        if action == "resume":
            return await service.resume(principal.user.id, campaign_id, request)
        if action == "retry_failed":
            return await service.retry_failed(principal.user.id, campaign_id, request)
        return await service.cancel(principal.user.id, campaign_id, request)
    except CampaignNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except CampaignVersionConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except CampaignTransitionInvalid as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The campaign database is unavailable."
        ) from exc


@app.post(
    "/api/v1/campaigns/{campaign_id}/execute", response_model=WorkflowRunStarted, status_code=202
)
async def execute_campaign(
    campaign_id: UUID,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> WorkflowRunStarted:
    settings = get_settings()
    email_service: EmailIntegrationService = web_request.app.state.email_integration_service
    campaign_service: CampaignService = web_request.app.state.campaign_service
    try:
        campaign = await campaign_service.get(principal.user.id, campaign_id)
        if campaign.status != "approved":
            raise HTTPException(status_code=409, detail="Approve the campaign before execution.")
        if not email_service.configured:
            raise HTTPException(
                status_code=503,
                detail="Configure Google OAuth and encryption before campaign execution.",
            )
        connection = await email_service.status(principal.user.id)
        if not connection.connected:
            raise HTTPException(status_code=409, detail="Connect Gmail before campaign execution.")
        client: Client = web_request.app.state.temporal_client
        run_id = f"careerreach-campaign-{principal.user.id.hex}-{campaign_id.hex}"
        try:
            handle = await client.start_workflow(
                "careerreach.execute-approved-campaign",
                {"user_id": str(principal.user.id), "campaign_id": str(campaign_id)},
                id=run_id,
                task_queue=settings.temporal_task_queue,
            )
        except RPCError as start_error:
            handle = client.get_workflow_handle(run_id)
            try:
                await handle.describe()
            except RPCError:
                raise HTTPException(
                    status_code=503,
                    detail="Temporal could not start campaign execution.",
                ) from start_error
        return WorkflowRunStarted(run_id=handle.id)
    except CampaignNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except EmailIntegrationNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except EmailIntegrationNotConnected as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except EmailIntegrationProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The campaign database is unavailable."
        ) from exc
    except RPCError as exc:
        raise HTTPException(
            status_code=503, detail="Temporal is unavailable for campaign execution."
        ) from exc


@app.get("/api/v1/integrations/google-mail", response_model=EmailIntegrationStatus)
async def google_mail_status(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> EmailIntegrationStatus:
    service: EmailIntegrationService = web_request.app.state.email_integration_service
    try:
        return await service.status(principal.user.id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The email integration database is unavailable."
        ) from exc


@app.get("/api/v1/integrations/google-mail/authorize", response_model=EmailAuthorizationUrl)
async def authorize_google_mail(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> EmailAuthorizationUrl:
    service: EmailIntegrationService = web_request.app.state.email_integration_service
    try:
        return EmailAuthorizationUrl.model_validate(
            {"authorization_url": await service.authorization_url(principal.user.id)}
        )
    except EmailIntegrationNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The email integration database is unavailable."
        ) from exc


@app.get("/api/v1/integrations/google-mail/callback", response_model=EmailIntegrationStatus)
async def complete_google_mail_authorization(
    web_request: Request,
    code: str | None = Query(default=None, min_length=1, max_length=4_000),
    state: str | None = Query(default=None, min_length=1, max_length=500),
    error: str | None = Query(default=None, max_length=100),
) -> EmailIntegrationStatus:
    if error is not None:
        raise HTTPException(status_code=400, detail="Google Mail authorization was declined.")
    if code is None or state is None:
        raise HTTPException(
            status_code=400, detail="Google Mail authorization response is incomplete."
        )
    service: EmailIntegrationService = web_request.app.state.email_integration_service
    try:
        return await service.complete_authorization(code, state)
    except InvalidEmailOAuthState as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except EmailIntegrationNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except EmailIntegrationProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The email integration database is unavailable."
        ) from exc


@app.delete("/api/v1/integrations/google-mail", status_code=204)
async def disconnect_google_mail(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> None:
    service: EmailIntegrationService = web_request.app.state.email_integration_service
    try:
        await service.disconnect(principal.user.id)
    except EmailIntegrationNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The email integration database is unavailable."
        ) from exc


@app.post("/api/v1/integrations/google-mail/sync", response_model=EmailSyncResult)
async def sync_google_mail(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> EmailSyncResult:
    service: EmailIntegrationService = web_request.app.state.email_integration_service
    try:
        return await service.sync_inbox(principal.user.id)
    except EmailIntegrationNotConnected as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except EmailIntegrationNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except EmailIntegrationProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The email integration database is unavailable."
        ) from exc


@app.get("/api/v1/inbox/messages", response_model=list[SyncedEmailMessage])
async def list_synced_messages(
    web_request: Request,
    limit: int = Query(default=100, ge=1, le=500),
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> list[SyncedEmailMessage]:
    service: EmailIntegrationService = web_request.app.state.email_integration_service
    try:
        return await service.list_messages(principal.user.id, limit)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The inbox database is unavailable.") from exc


@app.post("/api/v1/inbox/classify", response_model=WorkflowRunStarted, status_code=202)
async def classify_inbox(
    web_request: Request,
    limit: int = Query(default=20, ge=1, le=50),
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> WorkflowRunStarted:
    settings = get_settings()
    client: Client = web_request.app.state.temporal_client
    run_id = f"careerreach-inbox-{principal.user.id.hex}-{uuid4().hex}"
    try:
        handle = await client.start_workflow(
            "careerreach.classify-inbox-batch",
            {"user_id": str(principal.user.id), "limit": limit},
            id=run_id,
            task_queue=settings.temporal_task_queue,
        )
        return WorkflowRunStarted(run_id=handle.id)
    except RPCError as exc:
        raise HTTPException(
            status_code=503, detail="Temporal is unavailable for inbox classification."
        ) from exc


@app.get("/api/v1/inbox/summary", response_model=InboxSummary)
async def inbox_summary(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> InboxSummary:
    service: InboxIntelligenceService = web_request.app.state.inbox_intelligence_service
    try:
        return await service.summary(principal.user.id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The inbox database is unavailable.") from exc


@app.post(
    "/api/v1/inbox/messages/{provider_message_id}/feedback",
    response_model=InboxFeedback,
)
async def provide_inbox_feedback(
    provider_message_id: str,
    request: InboxFeedbackRequest,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> InboxFeedback:
    service: InboxIntelligenceService = web_request.app.state.inbox_intelligence_service
    try:
        return await service.record_feedback(principal.user.id, provider_message_id, request)
    except InboxMessageNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The inbox database is unavailable.") from exc


@app.post("/api/v1/recruiters/discover", response_model=RecruiterDiscoveryResponse, status_code=201)
async def discover_recruiters(
    request: RecruiterDiscoveryRequest,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> RecruiterDiscoveryResponse:
    service: RecruiterDiscoveryService = web_request.app.state.recruiter_discovery_service
    billing_service: BillingService = web_request.app.state.billing_service
    try:
        async with billing_service.track_usage(principal.user.id, "discoveries"):
            return await service.discover(principal.user.id, request)
    except BillingLimitReached as exc:
        raise HTTPException(status_code=402, detail=str(exc)) from exc
    except BillingConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SearchNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SearchProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except DiscoveryEvidenceError as exc:
        raise HTTPException(
            status_code=502, detail="Recruiter discovery failed evidence validation."
        ) from exc
    except ModelConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ModelProviderError as exc:
        raise HTTPException(
            status_code=502, detail="The recruiter discovery model request failed."
        ) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The recruiter database is unavailable."
        ) from exc


@app.post("/api/v1/jobs/discover", response_model=list[CandidateJobLead], status_code=200)
async def discover_job_leads(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> list[CandidateJobLead]:
    service: OpportunityDiscoveryService = web_request.app.state.opportunity_discovery_service
    billing_service: BillingService = web_request.app.state.billing_service
    try:
        async with billing_service.track_usage(principal.user.id, "discoveries"):
            return await service.discover(principal.user.id)
    except BillingLimitReached as exc:
        raise HTTPException(status_code=402, detail=str(exc)) from exc
    except OpportunityProfileRequired as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except OpportunityPreferencesRequired as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except BillingConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SearchNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SearchProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The opportunity database is unavailable."
        ) from exc


@app.get("/api/v1/jobs/leads", response_model=list[CandidateJobLead])
async def list_job_leads(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> list[CandidateJobLead]:
    service: OpportunityDiscoveryService = web_request.app.state.opportunity_discovery_service
    try:
        return await service.list(principal.user.id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The opportunity database is unavailable."
        ) from exc


@app.put("/api/v1/jobs/leads/{lead_id}", status_code=204)
async def update_job_lead_status(
    lead_id: UUID,
    request: JobLeadStatusWrite,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> None:
    service: OpportunityDiscoveryService = web_request.app.state.opportunity_discovery_service
    try:
        await service.update_status(principal.user.id, lead_id, request.status)
    except OpportunityLeadNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The opportunity database is unavailable."
        ) from exc


@app.get("/api/v1/recruiters", response_model=list[RecruiterContact])
async def list_recruiters(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> list[RecruiterContact]:
    service: RecruiterDiscoveryService = web_request.app.state.recruiter_discovery_service
    try:
        return await service.list_contacts(principal.user.id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The recruiter database is unavailable."
        ) from exc


@app.post("/api/v1/jobs/{job_id}/match", response_model=CandidateJobMatch, status_code=201)
async def match_job(
    job_id: UUID,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> CandidateJobMatch:
    service: RecruiterDiscoveryService = web_request.app.state.recruiter_discovery_service
    try:
        return await service.match_job(principal.user.id, job_id)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ProfileRequired as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except DiscoveryEvidenceError as exc:
        raise HTTPException(
            status_code=502, detail="Candidate matching failed evidence validation."
        ) from exc
    except ModelConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ModelProviderError as exc:
        raise HTTPException(status_code=502, detail="The matching model request failed.") from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The matching database is unavailable."
        ) from exc


@app.post("/api/v1/recruiters/match", response_model=list[RecruiterMatchResult], status_code=201)
async def match_recruiters(
    request: RecruiterMatchRequest,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> list[RecruiterMatchResult]:
    service: RecruiterDiscoveryService = web_request.app.state.recruiter_discovery_service
    try:
        return await service.match_recruiters(principal.user.id, request)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ProfileRequired as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except DiscoveryEvidenceError as exc:
        raise HTTPException(
            status_code=502, detail="Recruiter matching failed evidence validation."
        ) from exc
    except ModelConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ModelProviderError as exc:
        raise HTTPException(status_code=502, detail="The matching model request failed.") from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The matching database is unavailable."
        ) from exc


@app.post("/api/v1/integrations/brave-search/test", response_model=ResearchIntegrationStatus)
async def test_search_connection(
    web_request: Request,
    _principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> ResearchIntegrationStatus:
    provider: BraveSearchProvider = web_request.app.state.search_provider
    try:
        result = await provider.test_connection()
    except SearchNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SearchProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return ResearchIntegrationStatus(
        configured=True,
        connected=True,
        checked_at=result.captured_at,
        result_count=len(result.results),
        message="Brave Search connection succeeded.",
    )


@app.get("/api/v1/research/search", response_model=WebResearchResponse)
async def web_search(
    web_request: Request,
    query: str = Query(min_length=3, max_length=500),
    count: int = Query(default=8, ge=1, le=10),
    _principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> WebResearchResponse:
    service: JobIntelligenceService = web_request.app.state.job_intelligence_service
    try:
        return await service.search(query, count)
    except SearchNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SearchProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@app.post("/api/v1/jobs", response_model=JobListing, status_code=201)
async def analyze_job(
    submission: JobSubmission,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> JobListing:
    service: JobIntelligenceService = web_request.app.state.job_intelligence_service
    try:
        return await service.analyze_job(principal.user.id, submission)
    except JobEvidenceValidationError as exc:
        raise HTTPException(
            status_code=502, detail="Job analysis failed evidence validation."
        ) from exc
    except ModelConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ModelProviderError as exc:
        raise HTTPException(
            status_code=502, detail="The job analysis model request failed."
        ) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The job database is unavailable.") from exc


@app.get("/api/v1/jobs", response_model=list[JobListingSummary])
async def list_jobs(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> list[JobListingSummary]:
    service: JobIntelligenceService = web_request.app.state.job_intelligence_service
    try:
        return await service.list_jobs(principal.user.id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The job database is unavailable.") from exc


@app.get("/api/v1/jobs/{job_id}", response_model=JobListing)
async def get_job(
    job_id: UUID,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> JobListing:
    service: JobIntelligenceService = web_request.app.state.job_intelligence_service
    try:
        return await service.get_job(principal.user.id, job_id)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The job database is unavailable.") from exc


@app.delete("/api/v1/jobs/{job_id}", status_code=204)
async def delete_job(
    job_id: UUID,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> None:
    service: JobIntelligenceService = web_request.app.state.job_intelligence_service
    try:
        await service.delete_job(principal.user.id, job_id)
    except JobNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="The job database is unavailable.") from exc


@app.post("/api/v1/companies/research", response_model=CompanyResearch, status_code=201)
async def research_company(
    request: CompanyResearchRequest,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> CompanyResearch:
    service: JobIntelligenceService = web_request.app.state.job_intelligence_service
    try:
        return await service.research_company(principal.user.id, request)
    except SearchNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SearchProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except NoResearchSources as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except CompanyEvidenceValidationError as exc:
        raise HTTPException(
            status_code=502, detail="Company research failed evidence validation."
        ) from exc
    except ModelConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ModelProviderError as exc:
        raise HTTPException(
            status_code=502, detail="The company research model request failed."
        ) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The company research database is unavailable."
        ) from exc


@app.get("/api/v1/companies/research", response_model=list[CompanyResearchSummary])
async def list_company_research(
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> list[CompanyResearchSummary]:
    service: JobIntelligenceService = web_request.app.state.job_intelligence_service
    try:
        return await service.list_company_research(principal.user.id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The company research database is unavailable."
        ) from exc


@app.get("/api/v1/companies/{company_id}/research", response_model=CompanyResearch)
async def get_company_research(
    company_id: UUID,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> CompanyResearch:
    service: JobIntelligenceService = web_request.app.state.job_intelligence_service
    try:
        return await service.get_company_research(principal.user.id, company_id)
    except CompanyResearchNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PostgresError as exc:
        raise HTTPException(
            status_code=503, detail="The company research database is unavailable."
        ) from exc


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/live")
async def liveness() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/health/ready")
async def readiness() -> dict[str, str]:
    database_url = get_settings().database_url
    if database_url is None:
        raise HTTPException(status_code=503, detail="Database is not configured.")
    try:
        async with await AsyncConnection.connect(database_url) as connection:
            await connection.execute("SELECT 1")
    except PostgresError as exc:
        raise HTTPException(status_code=503, detail="Database is unavailable.") from exc
    return {"status": "ready", "database": "ok"}


@app.get("/api/v1/agents", response_model=list[AgentDescriptor])
async def agents() -> list[AgentDescriptor]:
    return list_agents()


@app.post("/api/v1/workflows/plan", response_model=WorkflowPlan)
async def plan_workflow(
    request: WorkflowPlanRequest,
    web_request: Request,
    _principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> WorkflowPlan:
    orchestrator: WorkflowOrchestrator = web_request.app.state.orchestrator
    try:
        return await orchestrator.plan(request)
    except ModelConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except WorkflowValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ModelProviderError as exc:
        raise HTTPException(status_code=502, detail="The model provider request failed.") from exc
    except TimeoutError as exc:
        raise HTTPException(
            status_code=504, detail="The agent exceeded its execution timeout."
        ) from exc


@app.post("/api/v1/workflows/execute", response_model=WorkflowExecution)
async def execute_workflow(
    request: WorkflowPlanRequest,
    web_request: Request,
    _principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> WorkflowExecution:
    orchestrator: WorkflowOrchestrator = web_request.app.state.orchestrator
    try:
        return await orchestrator.execute(request)
    except ModelConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except WorkflowValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ModelProviderError as exc:
        raise HTTPException(status_code=502, detail="The model provider request failed.") from exc
    except TimeoutError as exc:
        raise HTTPException(
            status_code=504, detail="The agent exceeded its execution timeout."
        ) from exc


@app.post("/api/v1/workflow-runs", response_model=WorkflowRunStarted, status_code=202)
async def start_workflow(
    request: WorkflowPlanRequest,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> WorkflowRunStarted:
    settings = get_settings()
    if settings.model_api_key is None:
        raise HTTPException(status_code=503, detail="Agent workflows are not available right now.")
    client: Client = web_request.app.state.temporal_client
    run_id = f"careerreach-{principal.user.id.hex}-{uuid4().hex}"
    try:
        handle = await client.start_workflow(
            CareerReachWorkflow.run,
            request.model_dump(mode="json"),
            id=run_id,
            task_queue=settings.temporal_task_queue,
        )
    except RPCError as exc:
        raise HTTPException(
            status_code=503, detail="Temporal is unavailable for workflow execution."
        ) from exc
    return WorkflowRunStarted(run_id=handle.id)


@app.get("/api/v1/workflow-runs/{run_id}", response_model=WorkflowRunStatus)
async def get_workflow_run(
    run_id: str,
    web_request: Request,
    principal: AuthenticatedPrincipal = _AUTHENTICATED_PRINCIPAL,
) -> WorkflowRunStatus:
    if not run_id.startswith(f"careerreach-{principal.user.id.hex}-"):
        raise HTTPException(status_code=404, detail="Workflow run was not found.")
    client: Client = web_request.app.state.temporal_client
    handle = client.get_workflow_handle(run_id)
    try:
        description = await handle.describe()
        if description.status is None:
            raise HTTPException(status_code=502, detail="Temporal returned no workflow status.")
        status_name = description.status.name
        status = status_name.removeprefix("WORKFLOW_EXECUTION_STATUS_")
        result = await handle.result() if status == "COMPLETED" else None
    except RPCError as exc:
        raise HTTPException(
            status_code=503, detail="Temporal is unavailable for workflow status."
        ) from exc
    status_map = {
        "RUNNING": "running",
        "COMPLETED": "completed",
        "FAILED": "failed",
        "CANCELED": "cancelled",
        "TERMINATED": "terminated",
        "TIMED_OUT": "timed_out",
    }
    normalized = status_map.get(status)
    if normalized is None:
        raise HTTPException(
            status_code=502, detail="Temporal returned an unsupported workflow status."
        )
    return WorkflowRunStatus(
        run_id=run_id,
        status=cast(
            Literal["running", "completed", "failed", "cancelled", "terminated", "timed_out"],
            normalized,
        ),
        result=WorkflowExecution.model_validate(result) if result is not None else None,
    )
