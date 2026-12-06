export type Section =
  | "home"
  | "profile"
  | "opportunities"
  | "outreach"
  | "replies"
  | "connections"
  | "billing";

export type NavGroup = "Workspace" | "Career" | "Engagement" | "Account";

export interface NavItem {
  id: Section;
  label: string;
  icon: string;
  group: NavGroup;
  description: string;
}

export type AuthMode = "login" | "register";

export interface User {
  id: string;
  email: string;
  created_at: string;
}

export type BillingPlanKey = "free" | "pro_monthly" | "pro_annual";

export interface BillingPlan {
  key: BillingPlanKey;
  name: string;
  interval: "free" | "month" | "year";
  amount_paise: number;
  currency: "INR";
  available: boolean;
  features: string[];
}

export interface BillingUsage {
  feature: "discoveries" | "drafts";
  label: string;
  used: number;
  limit: number;
  period_start: string;
  resets_at: string;
}

export interface BillingStatus {
  plans: BillingPlan[];
  subscription: {
    plan_key: BillingPlanKey;
    paid_access: boolean;
    status:
      | "free"
      | "creating"
      | "created"
      | "authenticated"
      | "active"
      | "pending"
      | "halted"
      | "paused"
      | "cancelled"
      | "completed"
      | "expired"
      | "failed";
    current_period_end: string | null;
    cancel_at_period_end: boolean;
  };
  usage: BillingUsage[];
}

export interface BillingCheckoutSession {
  provider_subscription_id: string;
  key_id: string;
  plan_key: Exclude<BillingPlanKey, "free">;
  plan_name: string;
  email: string;
}

export type SkillProficiency = "beginner" | "intermediate" | "advanced" | "expert";

export type EmploymentType = "full_time" | "part_time" | "contract" | "internship";

export type WorkplaceType = "remote" | "hybrid" | "on_site";

export interface ProfileSkill {
  id: string;
  name: string;
  proficiency: SkillProficiency | null;
  years_experience: number | null;
}

export interface ProfileExperience {
  id: string;
  employer: string;
  title: string;
  location: string | null;
  description: string | null;
  start_date: string;
  end_date: string | null;
  currently_employed: boolean;
}

export interface ProfileEducation {
  id: string;
  institution: string;
  credential: string;
  field_of_study: string | null;
  start_year: number | null;
  end_year: number | null;
}

export interface Profile {
  id: string;
  user_id: string;
  version: number;
  full_name: string;
  headline: string | null;
  summary: string | null;
  target_titles: string[];
  target_locations: string[];
  target_regions: string[];
  employment_types: EmploymentType[];
  workplace_types: WorkplaceType[];
  target_job_description: string | null;
  github_url: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
  skills: ProfileSkill[];
  experiences: ProfileExperience[];
  education: ProfileEducation[];
  created_at?: string;
  updated_at?: string;
}

export interface Resume {
  id: string;
  file_name: string;
  content_type?: string;
  size_bytes: number;
  sha256?: string;
  parser_version?: string;
  uploaded_at: string;
  extraction_version: number | null;
  extraction_model: string | null;
}

export interface ResumeFact {
  value: string;
  source_quote: string;
}

export interface ResumeSkillFact {
  name: string;
  proficiency: SkillProficiency | null;
  years_experience: number | null;
  source_quote: string;
}

export interface ResumeExperienceFact {
  employer: string;
  title: string;
  location: string | null;
  description: string | null;
  start_date_text: string | null;
  end_date_text: string | null;
  source_quote: string;
}

export interface ResumeEducationFact {
  institution: string;
  credential: string;
  field_of_study: string | null;
  start_year: number | null;
  end_year: number | null;
  source_quote: string;
}

export interface ResumeExtraction {
  full_name: ResumeFact | null;
  headline: ResumeFact | null;
  summary: ResumeFact | null;
  target_titles: ResumeFact[];
  skills: ResumeSkillFact[];
  experiences: ResumeExperienceFact[];
  education: ResumeEducationFact[];
}

export interface ResumeDocument extends Resume {
  extracted_text: string;
  extraction: ResumeExtraction | null;
}

export type JobRequirementCategory =
  | "skill"
  | "experience"
  | "education"
  | "responsibility"
  | "location"
  | "work_authorization"
  | "compensation"
  | "other";

export interface JobRequirement {
  requirement: string;
  category: JobRequirementCategory;
  required: boolean;
  source_quote: string;
}

export interface JobAnalysis {
  role_summary: string;
  summary_quotes: string[];
  seniority: string | null;
  employment_type: string | null;
  requirements: JobRequirement[];
}

export interface Job {
  id: string;
  title: string;
  company_name: string;
  location: string | null;
  source_url?: string | null;
  source_captured_at?: string;
  version: number;
  created_at?: string;
  description?: string;
  analysis?: JobAnalysis;
}

export type JobLeadStatus = "new" | "saved" | "dismissed";

export interface JobLead {
  id: string;
  title: string;
  source_url: string;
  source_domain: string;
  snippet: string;
  search_query: string;
  captured_at: string;
  relevance_score: number;
  match_reasons: string[];
  status: JobLeadStatus;
  created_at: string;
  updated_at: string;
}

export interface RecruiterSource {
  id?: string;
  provider?: string;
  source_id?: string;
  source_url: string;
  source_title: string;
  source_snippet?: string;
  source_quote?: string;
  search_query?: string;
  captured_at: string;
}

export interface Recruiter {
  id: string;
  full_name: string;
  title: string;
  company_name: string;
  location: string | null;
  profile_url: string | null;
  sources: RecruiterSource[];
  created_at?: string;
  updated_at?: string;
}

export type OutreachTone = "warm" | "direct" | "formal";

export interface MatchEvidenceQuote {
  evidence_id: string;
  quote: string;
}

export interface OutreachPoint {
  point: string;
  evidence: MatchEvidenceQuote[];
}

export interface OutreachStrategy {
  objective: string;
  approach: string;
  talking_points: OutreachPoint[];
  call_to_action: string;
}

export interface OutreachEmail {
  subject: string;
  body: string;
  factual_claims?: OutreachPoint[];
}

export interface OutreachDraft {
  id: string;
  recruiter_id: string;
  job_id: string;
  version: number;
  strategy?: OutreachStrategy;
  email: OutreachEmail;
  tone: OutreachTone;
  model?: string;
  latency_ms?: number;
  created_at: string;
}

export type CampaignStatus =
  | "draft"
  | "awaiting_approval"
  | "approved"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled";

export type CampaignRecipientStatus =
  | "pending_approval"
  | "approved"
  | "queued"
  | "sending"
  | "sent"
  | "failed"
  | "unknown"
  | "cancelled";

export interface CampaignRecipient {
  id: string;
  draft_id: string;
  draft_version: number;
  recipient_email: string;
  status: CampaignRecipientStatus;
  email_snapshot: OutreachEmail;
  created_at: string;
}

export interface Campaign {
  id: string;
  name: string;
  status: CampaignStatus;
  version: number;
  recipient_count: number;
  recipients?: CampaignRecipient[];
  created_at?: string;
  updated_at: string;
  approved_at?: string | null;
}

export interface Company {
  company_id: string;
  company_name: string;
  latest_version: number;
  updated_at: string;
}

export type Category =
  | "positive_interest"
  | "request_information"
  | "referral"
  | "not_interested"
  | "out_of_office"
  | "automated"
  | "unclear";

export type ClassificationUrgency = "low" | "normal" | "high";

export interface Classification {
  category: Category;
  confidence: number;
  summary: string;
  urgency: ClassificationUrgency;
  suggested_next_step: string;
  evidence_quotes: string[];
}

export interface Message {
  provider_message_id: string;
  provider_thread_id: string;
  sender: string | null;
  recipients: string[];
  subject: string | null;
  received_at: string | null;
  snippet: string;
  body_text: string;
  labels: string[];
  classification: Classification | null;
  feedback_category: Category | null;
}

export interface InboxSummary {
  total_messages: number;
  classified_messages: number;
  unclassified_messages: number;
  feedback_count: number;
  category_counts: Partial<Record<Category, number>>;
  corrected_category_counts: Partial<Record<Category, number>>;
}

export interface Integration {
  provider?: "brave_search" | string;
  configured: boolean;
  connected: boolean | null;
  checked_at?: string | null;
  result_count?: number | null;
  message: string;
}

export interface GmailStatus {
  provider?: "gmail" | string;
  configured: boolean;
  connected: boolean;
  email: string | null;
  scopes?: string[];
  message: string;
}

export interface RunStarted {
  run_id: string;
  status?: "running";
}
