# CareerReach AI — Product Implementation Plan

## Product definition

CareerReach AI is a **candidate-first job discovery and outreach platform**. Candidates are the only customer persona. Recruiters and HR professionals are hiring contacts that the platform discovers for candidates; they do not sign in to a recruiter-facing product.

A candidate should be able to create an account, build and review a career profile from a resume, choose and edit target roles and job preferences, receive relevant and sourced job leads, see which hiring contacts are connected to those leads, prepare personalized outreach with selected resume and profile links, approve and send it, and manage replies, sentiment, and follow-ups in one pipeline.

AI should be visible through useful outcomes—career guidance, relevant leads, clear match explanations, and thoughtful drafts. Agent names, tools, prompts, and orchestration are internal implementation details. Candidate-facing progress should use plain-language workflow steps.

## Product guardrails

- Candidate accounts are self-service and publicly available for candidates to register.
- There is no recruiter customer persona or recruiter portal.
- Hiring contacts must be tied to a company, role, source, and discovery time. Never invent an identity or email address.
- Show sources and freshness for job and contact claims; distinguish verified facts from model-generated analysis.
- Candidates control target roles, locations, links, resume use, and outreach approval.
- Never send initial or follow-up email without explicit candidate approval. Stop scheduled follow-ups when a reply, opt-out, bounce, or other configured stop event occurs.
- Track delivery and reply state. Treat open tracking as a separate, opt-in product decision because it requires additional tracking technology and has privacy implications.
- Keep admin functions separate from candidate navigation and enforce privileged access, audit trails, and least privilege.

## What the repository already provides

The repository contains useful platform foundations, but they do not yet make the complete candidate product described above:

| Capability | Present foundation | Product gap |
| --- | --- | --- |
| Accounts and candidate profile | Registration, sign-in, account-scoped profile APIs, and candidate profile setup | Email verification/recovery and end-to-end onboarding validation |
| Resume | PDF/DOCX upload, extraction progress, source-grounded fact review, and resume selection for outreach | Database-backed end-to-end validation and clearer recovery for parsing failures |
| Candidate search preferences | Target titles, locations, regions, employment/workplace types, ideal role descriptions, and profile links are captured in setup | Apply these preferences to real recurring job discovery |
| Jobs and research | Manual job records, job analysis APIs, and company research | Autonomous, recurring discovery of fresh job leads from real sources |
| Hiring contacts | Recruiter discovery and match APIs | Source-driven discovery tied to live job leads, contact enrichment, and email verification |
| Matching | Candidate/job and recruiter match endpoints | A unified candidate-facing ranked opportunity feed with understandable fit reasons and editable preferences |
| Outreach | Grounded draft generation, campaign approval, Gmail integration | End-to-end candidate workflow, selected resume/profile attachments, follow-up policies, and complete event tracking |
| Replies | Gmail sync, intent classification, and feedback | Explicit sentiment analysis, reply-linked opportunity state, follow-up scheduling, and outcome learning |
| User experience | Candidate navigation for home, profile, opportunities, outreach, replies, and connections | Browser-tested onboarding and discovery progress; internal workflow details must remain hidden |
| Administration | No admin portal identified | Staff-only controls and operational support for production |

The previous ten engineering milestones delivered much of the technical base. They should not be treated as completion of this full product journey.

## Candidate journey

```mermaid
flowchart LR
    A[Create account] --> B[Build profile and add resume]
    B --> C[Review parsed facts and career insights]
    C --> D[Choose target roles and preferences]
    D --> E[Discover sourced job leads]
    E --> F[Review fit and verified hiring contacts]
    F --> G[Prepare personalized outreach]
    G --> H[Candidate approves and sends]
    H --> I[Track delivery, replies, and sentiment]
    I --> J[Schedule approved follow-ups and update outcomes]
```

## Phased implementation

Each phase is complete only when its acceptance checks pass in the running application and the documented evidence is reviewed. The phase order follows the candidate journey; internal agents remain behind these workflows.

### Phase 1 — Candidate product experience and navigation

**Status: Candidate navigation and core screens are implemented; responsive browser QA remains.**

- Redesign the workspace around `Home`, `My profile`, `Opportunities`, `Outreach`, `Replies`, and `Connections`.
- Remove the Agent Directory from candidate navigation. Show understandable task progress, evidence, decisions needing review, and recoverable errors instead of agent internals.
- Fold company research and hiring-contact discovery into an opportunity workflow; use candidate language such as “Hiring contacts.”
- Establish responsive visual design and a simple setup checklist, with clear empty, loading, parsing, success, and error states.

**Acceptance:** a new candidate can understand the next step without seeing agents, backend services, or API addresses; the core screens work on desktop and mobile.

### Phase 2 — Candidate onboarding, profile, and resume

**Status: Candidate profile, resume upload/review, and search preference flows are implemented; end-to-end database validation remains.**

- Build guided profile setup for experience, skills, education, location, work authorization, preferences, GitHub, LinkedIn, portfolio, and other candidate-approved links.
- Ask separately for work arrangement (remote, hybrid, on-site), employment type (full-time, part-time, contract, internship), and target regions/countries; do not assume a single market.
- Let candidates add, edit, prioritize, and remove target job titles and paste a sample or ideal job description as additional search context.
- Add resume upload, file validation, parsing progress, retry, and clear completion/error states.
- Show extracted facts with source quotes; let the candidate correct or remove facts before they are used for recommendations or outreach.
- Support multiple resume versions and let candidates select which version to use for each outreach campaign.
- Add email verification, password recovery, account export/deletion, and abuse controls before public launch.

**Acceptance:** candidate profile, search preferences, and reviewed resume facts persist to that candidate account; another account cannot access them; parsing failures are recoverable.

### Phase 3 — Career insights and editable target strategy

**Status: Not complete as a candidate workflow.**

- Generate a sourced summary of candidate strengths, adjacent role paths, skill gaps, and suggested job titles from the reviewed profile and resume.
- Let candidates accept, reject, add, and prioritize target roles, seniority, locations, remote preferences, and constraints.
- Explain which candidate evidence supports each insight and label uncertain recommendations.

**Acceptance:** changing target roles or constraints changes subsequent opportunity discovery; generated claims link back to candidate-provided evidence.

### Phase 4 — Autonomous job-lead discovery

**Status: Not implemented end to end; current UI relies on manually saved roles.**

- Integrate real job sources through supported APIs or licensed providers; define source coverage, cost, terms, and refresh frequency before selecting providers.
- Combine broad job-search sources with direct employer ATS job feeds where available. Preserve the original posting URL and provider attribution; send candidates to the employer's official application page when applying.
- Map candidate regions, workplace preferences, employment type, target roles, and optional role-description context into supported provider filters; apply remaining filters transparently in CareerReach.
- Search on a schedule using candidate-approved target criteria; support pause, refresh, and preference changes.
- Capture the posting URL, company, role, location, date seen, source timestamp, and evidence of current hiring activity.
- Deduplicate leads, detect stale or closed postings, and show when a source was last checked.

**Acceptance:** a candidate who completes setup receives current, deduplicated job leads from real sources with traceable evidence; no synthetic leads appear as real opportunities.

### Provider research for the first production integrations

Initial documentation review is a shortlist, not a purchase or final provider decision:

- **Broad job search:** Adzuna documents keyword/location and full-time filters, but its terms require a written agreement for ongoing commercial-product use; standard result descriptions are snippets. Do not ship it commercially without a suitable agreement and coverage/quality validation. [API search docs](https://developer.adzuna.com/docs/search) · [API terms](https://developer.adzuna.com/docs/terms_of_service)
- **Direct employer postings:** Lever's public postings API returns published job details, workplace type, commitment, and hosted application URLs for a known company's board. It does not provide global full-text job search, so treat it as a direct-source connector, not the only discovery source. [Lever Postings API](https://github.com/lever/postings-api)
- **Hiring-contact discovery and enrichment:** Apollo documents people search plus enrichment for work email and optional mobile numbers. Mobile results can be asynchronous and cost eight additional credits per matched person on the documented plan; credit consumption and permitted candidate-outreach use must be reviewed before enabling it. [People search](https://docs.apollo.io/reference/people-api-search) · [Enrichment](https://docs.apollo.io/reference/people-enrichment) · [Credits](https://docs.apollo.io/docs/api-pricing)
- **Email finding and verification:** Hunter documents finding a likely address from a name and company domain, checking deliverability, and returning source/provenance data when available. It is an email verification/enrichment candidate, not a substitute for establishing that the contact is relevant to an open job. [Hunter API](https://hunter.io/api-documentation)

Provider selection must compare candidate-market coverage, source freshness, mobile/email match rate, regional privacy and marketing rules, terms for a candidate job-search product, rate limits, attribution, support, and total cost per usable lead. Keep credentials in the production secret manager and route provider controls through the admin portal. Do not promise that every contact will have an email or mobile number.

### Phase 5 — Hiring-contact discovery and verification

**Status: Partial discovery foundation; no complete verified-contact workflow.**

- Find relevant recruiters, HR staff, and hiring contacts for a specific company and role using supported, lawful data sources.
- Run discovery after candidate preferences and job leads are defined; show an email or mobile number only when a provider returns it, and distinguish verified, unverified, and unavailable.
- Enrich contact details only from approved providers or public evidence; verify email deliverability through a provider.
- Retain source, capture time, verification method, confidence, and freshness; clearly label unknown or unverified fields.
- Store contacts as candidate opportunity data, not as recruiter user accounts.

**Acceptance:** each suggested contact explains why they are relevant to the lead and where their details came from; unverified addresses are never presented as verified.

### Phase 6 — Fit ranking and opportunity feed

**Status: Partial API matching foundation; no unified opportunity feed.**

- Rank job leads against candidate experience, skills, target roles, location, seniority, and preferences.
- Rank hiring contacts for the candidate and specific opportunity.
- Explain match factors and gaps with links to candidate and job evidence; allow candidates to tune priorities and give feedback.
- Evaluate keyword retrieval, embeddings with pgvector, and reranking against labeled examples before enabling them in production.

**Acceptance:** candidates can sort and filter opportunities, understand each ranking, and see matching update when they change their preferences.

### Phase 7 — Personalized outreach preparation

**Status: Partial grounded draft foundation; candidate materials and full workflow missing.**

- Draft concise, natural messages tied to the selected opportunity and contact, using only verified company facts and candidate-approved experience.
- Let candidates edit drafts, choose a tone, and preview the complete message and recipient.
- Attach the selected resume and include candidate-approved GitHub, LinkedIn, or portfolio links where appropriate.
- Run quality checks for factual grounding, relevance, tone, missing attachments, duplicate outreach, and sensitive data before approval.

**Acceptance:** each draft has a visible evidence trail, is editable, contains no unsupported candidate or company claims, and uses only materials selected by the candidate.

### Phase 8 — Approval, email delivery, tracking, and follow-up scheduling

**Status: Partial Gmail and approval foundation; automated follow-up workflow missing.**

- Provide Gmail connection and connection testing in candidate-facing `Connections` settings.
- Present a final recipient/message/attachment review and require explicit approval before sending.
- Record queued, sent, failed, bounced, replied, and stopped states where provider events support them.
- Schedule candidate-configurable follow-up reminders; require approval for each follow-up message unless the candidate explicitly configures a bounded policy.
- Automatically cancel planned follow-ups on reply, bounce, opt-out, or candidate cancellation; enforce duplicate and rate limits.

**Acceptance:** a candidate can trace each message and follow-up from draft through its latest delivery/reply state; no message is sent without the configured approval rule.

### Phase 9 — Reply intelligence, sentiment, and career outcomes

**Status: Partial reply intent classification and correction; sentiment and outcome workflow missing.**

- Sync email threads and connect each response to the appropriate contact, opportunity, and campaign.
- Distinguish **intent** (interview request, referral, question, rejection, out of office, unclear) from **sentiment** (positive, neutral, negative, mixed), each with confidence and supporting excerpts.
- Let candidates correct classifications and sentiment; use corrections in evaluation datasets with privacy controls.
- Track no response, follow-up, interview, offer, rejection, and candidate-closed outcomes in a personal pipeline.
- Recommend the next candidate-controlled action and show outcome trends by role, source, and outreach approach.

**Acceptance:** a candidate can see why a message received a sentiment and intent label, correct it, and track the opportunity to a final outcome; the system does not send an action based only on a sentiment score.

### Phase 10 — Staff-only admin portal and operational control plane

**Status: Not implemented.**

- Create a separate, staff-only portal and API authorization boundary; it is never shown in candidate navigation or public registration.
- Provide least-privilege roles for platform operations and support, enforced MFA, session controls, and auditable admin actions.
- Manage candidate account support actions, access requests, abuse reports, and deletion/export workflows without exposing resume or email content by default.
- Show provider health, workflow queues, delivery failures, integration status, usage/cost summaries, evaluation results, and incident controls.
- Configure supported job regions and provider schedules, plus versioned runtime policies, feature flags, model/task routing, confidence thresholds, and global campaign pause/resume.
- Store provider credentials in a deployment secret manager. Admins may rotate credentials through a secure flow; secret values must never be re-displayed or logged.

**Acceptance:** candidate and admin sessions are isolated; every privileged operation is authorized and audited; the admin portal can pause unsafe delivery without needing a code deploy.

### Phase 11 — Production platform, safety, and pilot

**Status: Local Docker Compose foundation only.**

- Establish staging and production environments, infrastructure-as-code, managed PostgreSQL/pgvector, durable workers, encrypted resume storage, secret management, backups, migrations, and rollback procedures.
- Add tracing and operational dashboards for source quality, contact verification, match quality, outreach quality, sentiment accuracy, workflow recovery, latency, and cost.
- Create reproducible evaluation datasets and release gates for discovery relevance, contact accuracy, factual grounding, policy compliance, sentiment, and follow-up behavior.
- Add data retention/deletion policies, audit review, rate limits, abuse detection, incident response, and candidate consent controls.
- Run a small opt-in candidate pilot; use candidate feedback and measured results to set launch thresholds.

**Acceptance:** a staged end-to-end run is recoverable, observable, secure, and has passed the product quality gates before public production launch.

## Admin configuration recommendation

Use **both deployment configuration and an admin portal**, each for different responsibilities:

| Configure in production/deployment systems | Configure in the admin portal |
| --- | --- |
| Cloud resources, networking, DNS/TLS, database and storage, worker capacity, secret-manager access, CI/CD, backups, and environment-specific endpoints | Provider connection status, discovery schedules, feature flags, versioned model/prompt policies, safe quality thresholds, campaign limits, operational queues, support workflows, and global pause controls |
| Immutable infrastructure definitions and deployment approvals | Authenticated, role-checked, audited runtime changes with rollback/version history |
| Secret values remain in a secret manager and are injected at runtime | Admin UI can request rotation or show configured/not-configured state, never reveal the stored value |

Candidate registration remains open to candidates. Administrative access is private, separately authenticated, and never granted through ordinary candidate signup.

## MVP release gate

Do not call the candidate product complete until one real candidate can complete this entire loop locally and in staging: **sign up → set up profile and resume → review parsed insights → choose target roles, employment type, work arrangement, and regions → receive sourced job leads → review relevant hiring contacts and their verified contact channels → edit an evidence-grounded email with selected candidate materials → approve and send → see reply/sentiment and follow-up status → record an outcome.** Admins must be able to monitor health, change approved runtime settings, support accounts, audit actions, and pause delivery without seeing secrets or exposing candidate data unnecessarily.

The README should remain a product overview and setup guide. Track phase progress in this plan and in pull requests, not as a README progress bar.
