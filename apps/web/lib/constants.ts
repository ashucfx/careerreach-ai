import type {
  CampaignStatus,
  Category,
  EmploymentType,
  NavGroup,
  NavItem,
  OutreachTone,
  WorkplaceType,
} from "@/lib/types";

export const BRAND_COLORS = {
  executiveMidnight: "#0F1E36",
  signalCobalt: "#1D5EFF",
  verifiedTeal: "#0D9488",
  studioAlabaster: "#F8FAFC",
} as const;

export const NAV_GROUPS: readonly NavGroup[] = [
  "Workspace",
  "Career",
  "Engagement",
  "Account",
] as const;

export const NAVIGATION: readonly NavItem[] = [
  {
    id: "home",
    label: "Home",
    icon: "analytics",
    group: "Workspace",
    description: "Live overview of your job pipeline, readiness, and outreach momentum.",
  },
  {
    id: "profile",
    label: "My Profile",
    icon: "profile",
    group: "Workspace",
    description: "Candidate experience, skills, preferences, links, and resume evidence.",
  },
  {
    id: "opportunities",
    label: "Opportunities",
    icon: "jobs",
    group: "Career",
    description: "Saved roles, evidence-backed job analyses, and company intelligence.",
  },
  {
    id: "outreach",
    label: "Outreach",
    icon: "campaign",
    group: "Engagement",
    description: "Recruiter discovery, grounded message drafts, and approval-gated campaigns.",
  },
  {
    id: "replies",
    label: "Replies",
    icon: "inbox",
    group: "Engagement",
    description: "Synced mailbox replies, AI classification, and feedback corrections.",
  },
  {
    id: "connections",
    label: "Connections",
    icon: "company",
    group: "Account",
    description: "Gmail authorization, web research integration, and account access.",
  },
  {
    id: "billing",
    label: "Plan & billing",
    icon: "billing",
    group: "Account",
    description: "Review your plan, monthly usage, and subscription.",
  },
] as const;

export const CATEGORIES: readonly Category[] = [
  "positive_interest",
  "request_information",
  "referral",
  "not_interested",
  "out_of_office",
  "automated",
  "unclear",
] as const;

export const CATEGORY_LABELS: Record<Category, string> = {
  positive_interest: "Positive interest",
  request_information: "Information requested",
  referral: "Referral",
  not_interested: "Not interested",
  out_of_office: "Out of office",
  automated: "Automated",
  unclear: "Needs review",
};

export interface CategoryColorTokens {
  bg: string;
  text: string;
  border: string;
  dot: string;
  badgeClass: string;
}

export const CATEGORY_COLORS: Record<Category, CategoryColorTokens> = {
  positive_interest: {
    bg: "#ECFDF5",
    text: "#0D9488",
    border: "#99F6E4",
    dot: "#0D9488",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200",
  },
  request_information: {
    bg: "#EFF6FF",
    text: "#1D5EFF",
    border: "#BFDBFE",
    dot: "#1D5EFF",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  referral: {
    bg: "#F0FDFA",
    text: "#0F766E",
    border: "#99F6E4",
    dot: "#14B8A6",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  not_interested: {
    bg: "#FEF2F2",
    text: "#DC2626",
    border: "#FECACA",
    dot: "#DC2626",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  out_of_office: {
    bg: "#F8FAFC",
    text: "#475569",
    border: "#E2E8F0",
    dot: "#64748B",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
  automated: {
    bg: "#F1F5F9",
    text: "#64748B",
    border: "#CBD5E1",
    dot: "#94A3B8",
    badgeClass: "bg-slate-100 text-slate-500 border-slate-200",
  },
  unclear: {
    bg: "#FFFBEB",
    text: "#D97706",
    border: "#FDE68A",
    dot: "#F59E0B",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
};

export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  draft: "Draft",
  awaiting_approval: "Awaiting approval",
  approved: "Approved",
  running: "Sending",
  paused: "Paused",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

export const CAMPAIGN_STATUS_COLORS: Record<
  CampaignStatus,
  { bg: string; text: string; border: string }
> = {
  draft: { bg: "#F1F5F9", text: "#475569", border: "#CBD5E1" },
  awaiting_approval: { bg: "#FFFBEB", text: "#B45309", border: "#FDE68A" },
  approved: { bg: "#ECFDF5", text: "#047857", border: "#A7F3D0" },
  running: { bg: "#EFF6FF", text: "#1D5EFF", border: "#BFDBFE" },
  paused: { bg: "#F8FAFC", text: "#0F1E36", border: "#CBD5E1" },
  completed: { bg: "#F0FDFA", text: "#0D9488", border: "#99F6E4" },
  failed: { bg: "#FEF2F2", text: "#DC2626", border: "#FECACA" },
  cancelled: { bg: "#FEF2F2", text: "#991B1B", border: "#FECACA" },
};

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  internship: "Internship",
};

export const WORKPLACE_TYPE_LABELS: Record<WorkplaceType, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  on_site: "On-site",
};

export const OUTREACH_TONES: ReadonlyArray<{
  value: OutreachTone;
  label: string;
  description: string;
}> = [
  { value: "warm", label: "Warm", description: "Conversational and personable" },
  { value: "direct", label: "Direct", description: "Concise and to the point" },
  { value: "formal", label: "Formal", description: "Executive and structured" },
] as const;
