"use client";

import { motion } from "framer-motion";

import {
  AppIcon,
  Button,
  Card,
  MetricCard,
  PageHeader,
  ProgressSteps,
  type ChecklistStep,
} from "@/components/ui";
import type {
  Campaign,
  GmailStatus,
  InboxSummary,
  Integration,
  Job,
  Profile,
  Recruiter,
  Resume,
  Section,
  User,
} from "@/lib/types";

export interface HomeScreenProps {
  user: User | null;
  profile: Profile | null;
  resumes: Resume[];
  jobs: Job[];
  recruiters: Recruiter[];
  campaigns: Campaign[];
  inboxSummary: InboxSummary | null;
  gmail: GmailStatus | null;
  researchIntegration: Integration | null;
  onNavigate: (section: Section) => void;
}

export function HomeScreen({
  user,
  profile,
  resumes,
  jobs,
  recruiters,
  campaigns,
  inboxSummary,
  gmail,
  researchIntegration,
  onNavigate,
}: HomeScreenProps) {
  const firstName = user?.email.split("@")[0].split(/[._-]/)[0] ?? "there";
  const activeCampaigns = campaigns.filter((item) =>
    ["approved", "running", "paused"].includes(item.status),
  ).length;

  const hasPreferences = Boolean(
    profile &&
      (profile.target_titles.length > 0 ||
        profile.workplace_types.length > 0 ||
        profile.employment_types.length > 0 ||
        profile.target_regions.length > 0),
  );

  const setupSteps: ChecklistStep[] = [
    {
      id: "profile",
      title: "Build your candidate profile",
      description: profile
        ? `Profile v${profile.version} active with ${profile.skills.length} skills.`
        : "Add your headline, summary, skills, and experience.",
      completed: Boolean(profile),
      actionLabel: "Open My Profile",
      onAction: () => onNavigate("profile"),
    },
    {
      id: "resume",
      title: "Upload your resume",
      description:
        resumes.length > 0
          ? `${resumes.length} resume${resumes.length === 1 ? "" : "s"} saved in your workspace.`
          : "Upload a PDF or DOCX resume to extract verifiable facts.",
      completed: resumes.length > 0,
      actionLabel: "Upload resume",
      onAction: () => onNavigate("profile"),
    },
    {
      id: "preferences",
      title: "Set target roles & work preferences",
      description: hasPreferences
        ? "Target roles, work arrangement, and regions configured."
        : "Choose remote/hybrid/on-site, employment type, and target regions.",
      completed: hasPreferences,
      actionLabel: "Set preferences",
      onAction: () => onNavigate("profile"),
    },
    {
      id: "gmail",
      title: "Connect your email for outreach & replies",
      description: gmail?.connected
        ? `Connected as ${gmail.email ?? "Gmail"}.`
        : "Connect Gmail so approved outreach and reply tracking work end to end.",
      completed: Boolean(gmail?.connected),
      actionLabel: "Manage connections",
      onAction: () => onNavigate("connections"),
    },
  ];

  const allSetupDone = setupSteps.every((s) => s.completed);

  return (
    <>
      <motion.div
        className="welcome-panel"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <div className="welcome-copy">
          <span className="eyebrow light">Your career workspace</span>
          <h1>Good to see you, {firstName}.</h1>
          <p>
            Small, deliberate steps. Grounded in your experience, verified hiring
            contacts, and the opportunities ahead.
          </p>
          <Button variant="light" onClick={() => onNavigate("opportunities")}>
            Explore opportunities <span aria-hidden="true">→</span>
          </Button>
        </div>

        <div className="welcome-mark" aria-hidden="true">
          <motion.span
            className="orbit orbit-one"
            animate={{ rotate: 360 }}
            transition={{ duration: 36, repeat: Infinity, ease: "linear" }}
          />
          <motion.span
            className="orbit orbit-two"
            animate={{ rotate: -360 }}
            transition={{ duration: 54, repeat: Infinity, ease: "linear" }}
          />
          <span className="orbit-core">
            <AppIcon name="jobs" size={38} />
          </span>
          <motion.span
            className="orbit-node node-one"
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.span
            className="orbit-node node-two"
            animate={{ y: [0, 5, 0] }}
            transition={{ duration: 4.1, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.span
            className="orbit-node node-three"
            animate={{ x: [0, 4, 0] }}
            transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
      </motion.div>

      <PageHeader
        eyebrow="Overview"
        title="Your next move, in view."
        subtitle="A live snapshot of the roles, hiring contacts, outreach, and replies in your pipeline."
      />

      <div className="metric-grid">
        <MetricCard
          label="Saved opportunities"
          value={jobs.length}
          detail="Roles in your workspace"
          icon="jobs"
          tint="blue"
          onClick={() => onNavigate("opportunities")}
        />
        <MetricCard
          label="Hiring contacts"
          value={recruiters.length}
          detail="Contacts with retained sources"
          icon="recruiter"
          tint="teal"
          onClick={() => onNavigate("opportunities")}
        />
        <MetricCard
          label="Active outreach"
          value={activeCampaigns}
          detail={`${campaigns.length} total campaigns`}
          icon="campaign"
          tint="violet"
          onClick={() => onNavigate("outreach")}
        />
        <MetricCard
          label="Replies to review"
          value={inboxSummary?.unclassified_messages ?? "—"}
          detail={gmail?.connected ? "Gmail sync available" : "Connect Gmail to sync"}
          icon="inbox"
          tint="amber"
          onClick={() => onNavigate("replies")}
        />
      </div>

      <div className="dashboard-grid">
        <Card className="focus-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">
                {allSetupDone ? "Suggested focus" : "Getting started"}
              </span>
              <h3>
                {allSetupDone
                  ? "Keep your pipeline moving"
                  : "Complete your candidate setup"}
              </h3>
            </div>
            <span className="status-chip">
              {profile ? "Profile active" : "Setup needed"}
            </span>
          </div>

          {!allSetupDone ? (
            <ProgressSteps steps={setupSteps} />
          ) : (
            <>
              <div className="focus-step">
                <span className="step-index">01</span>
                <div>
                  <strong>Keep your story current</strong>
                  <p>
                    Profile version {profile?.version} is ready with {resumes.length}{" "}
                    resume{resumes.length === 1 ? "" : "s"}.
                  </p>
                </div>
                <button
                  type="button"
                  className="arrow-button"
                  onClick={() => onNavigate("profile")}
                  aria-label="Open My Profile"
                >
                  →
                </button>
              </div>
              <div className="focus-step">
                <span className="step-index">02</span>
                <div>
                  <strong>Review opportunities &amp; hiring contacts</strong>
                  <p>
                    {jobs.length
                      ? `${jobs.length} role${jobs.length === 1 ? "" : "s"} and ${recruiters.length} hiring contact${recruiters.length === 1 ? "" : "s"} saved.`
                      : "Analyze a job to discover relevant hiring contacts."}
                  </p>
                </div>
                <button
                  type="button"
                  className="arrow-button"
                  onClick={() => onNavigate("opportunities")}
                  aria-label="Open Opportunities"
                >
                  →
                </button>
              </div>
              <div className="focus-step">
                <span className="step-index">03</span>
                <div>
                  <strong>Stay close to replies</strong>
                  <p>
                    {inboxSummary
                      ? `${inboxSummary.classified_messages} replies classified; ${inboxSummary.feedback_count} corrections saved.`
                      : "Sync Gmail to bring replies into your workspace."}
                  </p>
                </div>
                <button
                  type="button"
                  className="arrow-button"
                  onClick={() => onNavigate("replies")}
                  aria-label="Open Replies"
                >
                  →
                </button>
              </div>
            </>
          )}
        </Card>

        <Card className="activity-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Connected tools</span>
              <h3>Workspace readiness</h3>
            </div>
            <button
              type="button"
              className="text-button"
              onClick={() => onNavigate("connections")}
            >
              Manage
            </button>
          </div>

          <div className="integration-row">
            <span className="integration-icon">
              <AppIcon name="inbox" />
            </span>
            <span className="integration-copy">
              <strong>Gmail</strong>
              <small>
                {gmail?.email ??
                  (gmail?.configured ? "Not connected yet" : "Credentials needed")}
              </small>
            </span>
            <span
              className={`connection-label ${gmail?.connected ? "connected" : "disconnected"}`}
            >
              <i />
              {gmail?.connected ? "Connected" : "Not connected"}
            </span>
          </div>

          <div className="integration-row">
            <span className="integration-icon">
              <AppIcon name="company" />
            </span>
            <span className="integration-copy">
              <strong>Web research</strong>
              <small>
                {researchIntegration?.message ?? "Checking source availability"}
              </small>
            </span>
            <span
              className={`connection-label ${researchIntegration?.connected ? "connected" : "disconnected"}`}
            >
              <i />
              {researchIntegration?.connected ? "Connected" : "Not connected"}
            </span>
          </div>

          <div className="agent-note">
            <span className="agent-note-icon">
              <AppIcon name="campaign" />
            </span>
            <div>
              <strong>You stay in control of every message</strong>
              <p>
                Outreach drafts and campaigns always require your explicit approval
                before any email is sent.
              </p>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
