"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState, type FormEvent } from "react";

import { AppIcon, Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { CAMPAIGN_STATUS_LABELS, OUTREACH_TONES } from "@/lib/constants";
import type {
  Campaign,
  CampaignStatus,
  Job,
  OutreachDraft,
  Profile,
  Recruiter,
  Resume,
  RunStarted,
} from "@/lib/types";

export interface OutreachScreenProps {
  campaigns: Campaign[];
  recruiters: Recruiter[];
  jobs: Job[];
  resumes: Resume[];
  profile: Profile | null;
  token: string | null;
  busy: boolean;
  onRefresh: () => void;
  onNotice: (message: string) => void;
  onBusy: (busy: boolean) => void;
}

function statusTone(status: CampaignStatus) {
  if (status === "approved" || status === "completed") return "success";
  if (status === "running") return "info";
  if (status === "awaiting_approval" || status === "paused") return "warning";
  if (status === "failed" || status === "cancelled") return "error";
  return "neutral";
}

export function OutreachScreen({
  campaigns,
  recruiters,
  jobs,
  resumes,
  profile,
  token,
  busy,
  onRefresh,
  onNotice,
  onBusy,
}: OutreachScreenProps) {
  const [drafts, setDrafts] = useState<OutreachDraft[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftPreview, setDraftPreview] = useState<OutreachDraft | null>(null);
  const [selectedResumeId, setSelectedResumeId] = useState<string>("");
  const [includeLinks, setIncludeLinks] = useState<Array<"github" | "linkedin" | "portfolio">>([]);

  function toggleLink(link: "github" | "linkedin" | "portfolio") {
    setIncludeLinks((prev) =>
      prev.includes(link) ? prev.filter((item) => item !== link) : [...prev, link],
    );
  }

  async function createDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const values = new FormData(event.currentTarget);
    setDraftBusy(true);
    try {
      const draft = await apiRequest<OutreachDraft>("/outreach/drafts", token, {
        method: "POST",
        body: JSON.stringify({
          recruiter_id: values.get("recruiter_id"),
          job_id: values.get("job_id"),
          tone: values.get("tone"),
          context: values.get("context") || null,
          resume_id: selectedResumeId || null,
          include_links: includeLinks,
        }),
      });
      setDrafts((current) => [draft, ...current]);
      setDraftPreview(draft);
      onNotice("Evidence-grounded outreach draft created. Review it before creating a campaign.");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not create draft.");
    } finally {
      setDraftBusy(false);
    }
  }

  async function createCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const values = new FormData(event.currentTarget);
    const draft = drafts.find((item) => item.id === values.get("draft_id"));
    if (!draft) {
      onNotice("Create a draft in this session before creating a campaign.");
      return;
    }
    onBusy(true);
    try {
      await apiRequest("/campaigns", token, {
        method: "POST",
        body: JSON.stringify({
          name: values.get("name"),
          recipients: [
            {
              draft_id: draft.id,
              recipient_email: values.get("recipient_email"),
            },
          ],
        }),
      });
      setExpanded(false);
      onNotice("Campaign created as a draft. Submit and approve it when you’re ready to send.");
      onRefresh();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not create campaign.");
    } finally {
      onBusy(false);
    }
  }

  async function campaignAction(campaign: Campaign, action: string) {
    if (!token) return;
    onBusy(true);
    try {
      await apiRequest(`/campaigns/${campaign.id}/transition`, token, {
        method: "POST",
        body: JSON.stringify({ action, expected_version: campaign.version }),
      });
      onNotice(`Campaign ${action.replaceAll("_", " ")} completed.`);
      onRefresh();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Campaign action failed.");
    } finally {
      onBusy(false);
    }
  }

  async function executeCampaign(campaign: Campaign) {
    if (!token) return;
    onBusy(true);
    try {
      const run = await apiRequest<RunStarted>(
        `/campaigns/${campaign.id}/execute`,
        token,
        { method: "POST" },
      );
      onNotice(`Approved outreach queued for delivery (reference: ${run.run_id}).`);
      onRefresh();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not start sending.");
    } finally {
      onBusy(false);
    }
  }

  function actionsFor(campaign: Campaign) {
    const actions: Array<{ label: string; action: string; primary?: boolean }> = [];
    if (campaign.status === "draft")
      actions.push({ label: "Submit for approval", action: "submit", primary: true });
    if (campaign.status === "awaiting_approval") {
      actions.push({ label: "Approve", action: "approve", primary: true });
      actions.push({ label: "Reject", action: "reject" });
    }
    if (campaign.status === "approved")
      actions.push({ label: "Send now", action: "execute", primary: true });
    if (campaign.status === "running") actions.push({ label: "Pause", action: "pause" });
    if (campaign.status === "paused")
      actions.push({ label: "Resume", action: "resume", primary: true });
    if (campaign.status === "failed")
      actions.push({ label: "Retry failed", action: "retry_failed", primary: true });
    if (!["completed", "cancelled"].includes(campaign.status))
      actions.push({ label: "Cancel", action: "cancel" });
    return actions;
  }

  return (
    <>
      <PageHeader
        eyebrow="Engagement"
        title="Outreach &amp; Approvals"
        subtitle="Prepare evidence-grounded messages, review every recipient, and approve before sending."
        right={
          <Button
            variant="primary"
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "Close composer" : "+ Draft outreach"}
          </Button>
        }
      />

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <Card className="composer-card">
              <div className="card-heading">
                <div>
                  <span className="eyebrow">Review before sending</span>
                  <h3>Prepare personalized outreach</h3>
                </div>
              </div>

              {drafts.length === 0 && (
                <form className="workspace-form" onSubmit={createDraft}>
                  <label className="field-label">
                    Hiring contact
                    <select name="recruiter_id" required defaultValue="">
                      <option value="" disabled>
                        Select a discovered hiring contact
                      </option>
                      {recruiters.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.full_name} · {item.company_name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field-label">
                    Target job
                    <select name="job_id" required defaultValue="">
                      <option value="" disabled>
                        Select a saved job
                      </option>
                      {jobs.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title} · {item.company_name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field-label">
                    Tone
                    <select name="tone" defaultValue="warm">
                      {OUTREACH_TONES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label} — {t.description}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field-label">
                    Additional factual context (optional)
                    <input
                      name="context"
                      maxLength={2000}
                      placeholder="e.g. Mention open-source work or mutual area of focus"
                    />
                  </label>

                  <label className="field-label">
                    Resume version to ground (optional)
                    <select
                      value={selectedResumeId}
                      onChange={(e) => setSelectedResumeId(e.target.value)}
                    >
                      <option value="">None — use profile only</option>
                      {resumes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.file_name}
                          {r.extraction_version ? ` (facts v${r.extraction_version})` : ""}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="field-label">
                    Include candidate-approved links
                    <div className="chip-toggle-group">
                      {(
                        [
                          { id: "github", label: "GitHub", url: profile?.github_url },
                          { id: "linkedin", label: "LinkedIn", url: profile?.linkedin_url },
                          { id: "portfolio", label: "Portfolio", url: profile?.portfolio_url },
                        ] as const
                      ).map((item) => {
                        const active = includeLinks.includes(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={!item.url}
                            className={`chip-toggle ${active ? "active" : ""}`}
                            title={item.url ?? `Add your ${item.label} URL in My Profile first`}
                            onClick={() => toggleLink(item.id)}
                          >
                            {active ? "✓ " : ""}
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="form-actions">
                    <span className="muted">
                      Every claim is checked against your profile, job, and contact evidence.
                    </span>
                    <Button
                      type="submit"
                      variant="primary"
                      loading={draftBusy}
                      disabled={!recruiters.length || !jobs.length}
                    >
                      {draftBusy ? "Drafting…" : "Generate draft"}
                    </Button>
                  </div>
                </form>
              )}

              {draftPreview && (
                <div className="draft-preview">
                  <div className="card-heading">
                    <div>
                      <span className="eyebrow">Draft preview · {draftPreview.tone}</span>
                      <h3>{draftPreview.email.subject}</h3>
                    </div>
                    <Badge tone="info">v{draftPreview.version}</Badge>
                  </div>
                  <p>{draftPreview.email.body}</p>
                </div>
              )}

              {drafts.length > 0 && (
                <form
                  className="workspace-form campaign-create-form"
                  onSubmit={createCampaign}
                >
                  <label className="field-label">
                    Campaign name
                    <input
                      name="name"
                      required
                      maxLength={200}
                      placeholder="e.g. Senior Backend outreach"
                    />
                  </label>
                  <label className="field-label">
                    Draft
                    <select name="draft_id" required defaultValue={drafts[0].id}>
                      {drafts.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.email.subject} · draft v{item.version}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field-label full-span">
                    Recipient email
                    <input name="recipient_email" type="email" required />
                  </label>
                  <div className="form-actions">
                    <span className="muted">
                      Creating a campaign does not send email. Explicit approval is required.
                    </span>
                    <Button type="submit" variant="primary" loading={busy}>
                      Create campaign
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Card className="data-list">
        <div className="data-list-head">
          <div>
            <strong>
              {campaigns.length} {campaigns.length === 1 ? "campaign" : "campaigns"}
            </strong>
            <span> · Approval-gated delivery</span>
          </div>
          <span className="live-label">
            <i /> Live data
          </span>
        </div>

        {campaigns.length ? (
          <div className="list-stack">
            {campaigns.map((campaign) => (
              <article className="list-card campaign-row" key={campaign.id}>
                <span className="list-icon">
                  <AppIcon name="campaign" />
                </span>
                <div className="list-main">
                  <strong>{campaign.name}</strong>
                  <span>
                    {campaign.recipient_count}{" "}
                    {campaign.recipient_count === 1 ? "recipient" : "recipients"} · v
                    {campaign.version} · Updated{" "}
                    {new Date(campaign.updated_at).toLocaleDateString()}
                  </span>
                </div>
                <Badge
                  tone={statusTone(campaign.status)}
                  pulse={campaign.status === "running"}
                >
                  {CAMPAIGN_STATUS_LABELS[campaign.status] ?? campaign.status}
                </Badge>
                <div className="campaign-actions">
                  {actionsFor(campaign).map(({ label, action, primary }) => (
                    <Button
                      key={action}
                      type="button"
                      variant={primary ? "primary" : "secondary"}
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        action === "execute"
                          ? void executeCampaign(campaign)
                          : void campaignAction(campaign, action)
                      }
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No outreach campaigns yet"
            description="Create a personalized, evidence-grounded draft for a saved job and hiring contact."
            icon="campaign"
          />
        )}
      </Card>
    </>
  );
}
