"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState, type FormEvent } from "react";

import { AppIcon, Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import type { Company, Job, JobLead, Recruiter } from "@/lib/types";

export interface OpportunitiesScreenProps {
  jobs: Job[];
  jobLeads: JobLead[];
  recruiters: Recruiter[];
  companies: Company[];
  token: string | null;
  onSaved: () => void;
  onNotice: (message: string) => void;
}

type OpportunityTab = "jobs" | "contacts" | "companies";

export function OpportunitiesScreen({
  jobs,
  jobLeads,
  recruiters,
  companies,
  token,
  onSaved,
  onNotice,
}: OpportunitiesScreenProps) {
  const [tab, setTab] = useState<OpportunityTab>("jobs");
  const [composerOpen, setComposerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [discovering, setDiscovering] = useState(false);

  async function submitJob(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const values = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await apiRequest("/jobs", token, {
        method: "POST",
        body: JSON.stringify({
          title: values.get("title"),
          company_name: values.get("company"),
          location: values.get("location") || null,
          source_url: values.get("source_url") || null,
          description: values.get("description"),
        }),
      });
      setComposerOpen(false);
      onNotice("Job saved and analyzed from the supplied description.");
      onSaved();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not analyze job.");
    } finally {
      setSaving(false);
    }
  }

  async function discoverContacts(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const values = new FormData(event.currentTarget);
    setSaving(true);
    try {
      const result = await apiRequest<{ recruiters: Recruiter[] }>(
        "/recruiters/discover",
        token,
        {
          method: "POST",
          body: JSON.stringify({
            company_name: values.get("company_name"),
            target_role: values.get("target_role"),
            location: values.get("location") || null,
            result_count: 6,
          }),
        },
      );
      setComposerOpen(false);
      onNotice(
        `Found ${result.recruiters.length} source-checked hiring contacts. Review each source before outreach.`,
      );
      onSaved();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Contact discovery failed.");
    } finally {
      setSaving(false);
    }
  }

  async function researchCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const values = new FormData(event.currentTarget);
    setSaving(true);
    try {
      const research = await apiRequest<{
        company_name: string;
        sources: unknown[];
      }>("/companies/research", token, {
        method: "POST",
        body: JSON.stringify({
          company_name: values.get("company_name"),
          query: values.get("query") || null,
          result_count: 6,
        }),
      });
      setComposerOpen(false);
      onNotice(
        `Research for ${research.company_name} completed from ${research.sources.length} source records.`,
      );
      onSaved();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Company research failed.");
    } finally {
      setSaving(false);
    }
  }

  async function discoverJobs() {
    if (!token) return;
    setDiscovering(true);
    try {
      await apiRequest<JobLead[]>("/jobs/discover", token, {
        method: "POST",
      });
      onNotice("Opportunity search completed. Review each sourced posting on its original site.");
      onSaved();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Opportunity search failed.");
    } finally {
      setDiscovering(false);
    }
  }

  async function updateLead(lead: JobLead, status: "saved" | "dismissed") {
    if (!token) return;
    try {
      await apiRequest(`/jobs/leads/${encodeURIComponent(lead.id)}`, token, {
        method: "PUT",
        body: JSON.stringify({ status }),
      });
      onNotice(status === "saved" ? "Opportunity saved to your list." : "Opportunity removed from your list.");
      onSaved();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not update this opportunity.");
    }
  }

  const actionLabel =
    tab === "jobs"
      ? composerOpen
        ? "Close form"
        : "+ Analyze a job"
      : tab === "contacts"
        ? composerOpen
          ? "Close form"
          : "+ Find hiring contacts"
        : composerOpen
          ? "Close form"
          : "+ Research a company";

  return (
    <>
      <PageHeader
        eyebrow="Career discovery"
        title="Opportunities &amp; Hiring Contacts"
        subtitle={tab === "jobs"
          ? "Find source-linked job leads using your candidate profile. Search shares your role, region, work preferences, and up to three skills with Brave Search; your name and resume are not sent."
          : "Review sourced hiring contacts and company context alongside your career opportunities."}
        right={
          <div className="opportunity-actions">
            {tab === "jobs" && (
              <Button variant="secondary" loading={discovering} onClick={() => void discoverJobs()}>
                {discovering ? "Searching your targets…" : "Find matching jobs"}
              </Button>
            )}
            <Button
              variant="primary"
              onClick={() => setComposerOpen((value) => !value)}
            >
              {actionLabel}
            </Button>
          </div>
        }
      />

      <div className="tabs-bar" role="tablist" aria-label="Opportunity views">
        {(
          [
            { id: "jobs", label: `Job leads (${jobs.length})` },
            { id: "contacts", label: `Hiring contacts (${recruiters.length})` },
            { id: "companies", label: `Companies (${companies.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`tab-pill ${tab === item.id ? "active" : ""}`}
            onClick={() => {
              setTab(item.id);
              setComposerOpen(false);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <AnimatePresence>
        {composerOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <Card className="composer-card">
              {tab === "jobs" && (
                <>
                  <div className="card-heading">
                    <div>
                      <span className="eyebrow">Source-grounded analysis</span>
                      <h3>Add a job description</h3>
                    </div>
                  </div>
                  <form className="workspace-form" onSubmit={submitJob}>
                    <label className="field-label">
                      Job title
                      <input name="title" required maxLength={200} />
                    </label>
                    <label className="field-label">
                      Company
                      <input name="company" required maxLength={200} />
                    </label>
                    <label className="field-label">
                      Location
                      <input name="location" maxLength={200} />
                    </label>
                    <label className="field-label">
                      Posting URL
                      <input name="source_url" type="url" />
                    </label>
                    <label className="field-label full-span">
                      Job description
                      <textarea
                        name="description"
                        required
                        minLength={100}
                        maxLength={50000}
                        placeholder="Paste the full job description (minimum 100 characters)..."
                      />
                    </label>
                    <div className="form-actions">
                      <span className="muted">
                        Requirements are extracted strictly from this description.
                      </span>
                      <Button type="submit" variant="primary" loading={saving}>
                        {saving ? "Analyzing…" : "Analyze & save"}
                      </Button>
                    </div>
                  </form>
                </>
              )}

              {tab === "contacts" && (
                <>
                  <div className="card-heading">
                    <div>
                      <span className="eyebrow">Hiring contact discovery</span>
                      <h3>Find relevant hiring contacts</h3>
                    </div>
                  </div>
                  <form className="workspace-form" onSubmit={discoverContacts}>
                    <label className="field-label">
                      Company
                      <input name="company_name" required maxLength={200} />
                    </label>
                    <label className="field-label">
                      Target role
                      <input name="target_role" required maxLength={200} />
                    </label>
                    <label className="field-label full-span">
                      Location (optional)
                      <input name="location" maxLength={200} />
                    </label>
                    <div className="form-actions">
                      <span className="muted">
                        Only contacts supported by public source evidence are retained.
                      </span>
                      <Button type="submit" variant="primary" loading={saving}>
                        {saving ? "Searching…" : "Find hiring contacts"}
                      </Button>
                    </div>
                  </form>
                </>
              )}

              {tab === "companies" && (
                <>
                  <div className="card-heading">
                    <div>
                      <span className="eyebrow">Company context</span>
                      <h3>Build a sourced company brief</h3>
                    </div>
                  </div>
                  <form className="workspace-form" onSubmit={researchCompany}>
                    <label className="field-label">
                      Company name
                      <input name="company_name" required maxLength={200} />
                    </label>
                    <label className="field-label">
                      Research focus (optional)
                      <input
                        name="query"
                        minLength={3}
                        maxLength={500}
                        placeholder="Hiring, product, engineering culture…"
                      />
                    </label>
                    <div className="form-actions">
                      <span className="muted">
                        All findings retain source URLs and capture timestamps.
                      </span>
                      <Button type="submit" variant="primary" loading={saving}>
                        {saving ? "Researching…" : "Research company"}
                      </Button>
                    </div>
                  </form>
                </>
              )}
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Card className="data-list">
        <div className="data-list-head">
          <div>
            <strong>
              {tab === "jobs"
                ? `${jobs.length} ${jobs.length === 1 ? "role" : "roles"}`
                : tab === "contacts"
                  ? `${recruiters.length} ${recruiters.length === 1 ? "contact" : "contacts"}`
                  : `${companies.length} ${companies.length === 1 ? "company" : "companies"}`}
            </strong>
            <span> · Loaded from your CareerReach account</span>
          </div>
          <span className="live-label">
            <i /> Live data
          </span>
        </div>

        {tab === "jobs" && (
          <>
            {jobLeads.length > 0 && (
              <section className="job-leads-section" aria-labelledby="job-leads-heading">
                <div className="job-leads-heading">
                  <div>
                    <span className="eyebrow">Matched to your profile</span>
                    <h3 id="job-leads-heading">Job leads matched to your profile</h3>
                    <p>
                      Ranked from search results using your target roles and preferences. Confirm
                      requirements and availability on the source page.
                    </p>
                  </div>
                  <Badge tone="success">{jobLeads.length} sourced</Badge>
                </div>
                <div className="list-stack">
                  {jobLeads.map((lead) => (
                    <article className="job-lead-card" key={lead.id}>
                      <div
                        className="job-lead-score"
                        aria-label={`Relevance estimate ${lead.relevance_score} out of 100`}
                      >
                        <strong>{lead.relevance_score}</strong>
                        <span>match</span>
                      </div>
                      <div className="job-lead-content">
                        <a
                          href={lead.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="job-lead-title"
                        >
                          {lead.title} <span aria-hidden="true">↗</span>
                        </a>
                        <span className="job-lead-source">
                          {lead.source_domain} · Found{" "}
                          {new Date(lead.captured_at).toLocaleDateString()}
                        </span>
                        <p>{lead.snippet}</p>
                        <ul className="job-lead-reasons">
                          {lead.match_reasons.map((reason) => (
                            <li key={reason}>{reason}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="job-lead-actions">
                        {lead.status === "saved" ? (
                          <Badge tone="success">Saved</Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => void updateLead(lead, "saved")}
                          >
                            Save lead
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void updateLead(lead, "dismissed")}
                        >
                          Dismiss
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
            {jobs.length ? (
              <div className="list-stack">
                {jobs.map((job) => (
                  <article className="list-card" key={job.id}>
                    <span className="list-icon">
                      <AppIcon name="jobs" />
                    </span>
                    <div className="list-main">
                      <strong>{job.title}</strong>
                      <span>
                        {job.company_name} · {job.location ?? "Location not specified"}
                      </span>
                    </div>
                    {job.source_url && (
                      <a
                        className="subtle-link"
                        href={job.source_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Posting ↗
                      </a>
                    )}
                    <Badge tone="neutral">v{job.version}</Badge>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No saved job analyses yet"
                description="Find matching job leads from your profile, or add a job description to analyze its requirements."
                icon="jobs"
              />
            )}
          </>
        )}

        {tab === "contacts" &&
          (recruiters.length ? (
            <div className="list-stack">
              {recruiters.map((contact) => (
                <article className="list-card" key={contact.id}>
                  <span className="list-icon">
                    <AppIcon name="recruiter" />
                  </span>
                  <div className="list-main">
                    <strong>{contact.full_name}</strong>
                    <span>
                      {contact.title} · {contact.company_name}
                      {contact.location ? ` · ${contact.location}` : ""}
                    </span>
                  </div>
                  {contact.profile_url ? (
                    <a
                      className="subtle-link"
                      href={contact.profile_url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Profile ↗
                    </a>
                  ) : (
                    contact.sources[0] && (
                      <a
                        className="subtle-link"
                        href={contact.sources[0].source_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Source ↗
                      </a>
                    )
                  )}
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No hiring contacts yet"
              description="Search for recruiters and hiring managers at your target companies with retained source evidence."
              icon="recruiter"
            />
          ))}

        {tab === "companies" &&
          (companies.length ? (
            <div className="list-stack">
              {companies.map((company) => (
                <article className="list-card" key={company.company_id}>
                  <span className="list-icon">
                    <AppIcon name="company" />
                  </span>
                  <div className="list-main">
                    <strong>{company.company_name}</strong>
                    <span>
                      Updated {new Date(company.updated_at).toLocaleDateString()}
                    </span>
                  </div>
                  <Badge tone="neutral">v{company.latest_version}</Badge>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No company briefs yet"
              description="Research a company to gather verified context for your outreach."
              icon="company"
            />
          ))}
      </Card>
    </>
  );
}
