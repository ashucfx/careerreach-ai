"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState, type DragEvent, type FormEvent } from "react";

import { AppIcon, Badge, Button, Card, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { EMPLOYMENT_TYPE_LABELS, WORKPLACE_TYPE_LABELS } from "@/lib/constants";
import type {
  EmploymentType,
  Profile,
  Resume,
  ResumeExtraction,
  WorkplaceType,
} from "@/lib/types";

import { ResumeFactReviewModal } from "./ResumeFactReviewModal";

export interface ProfileScreenProps {
  profile: Profile | null;
  resumes: Resume[];
  token: string | null;
  onSaved: () => void;
  onNotice: (message: string) => void;
}

interface EditableExperience {
  employer: string;
  title: string;
  location: string;
  description: string;
  start_date: string;
  end_date: string;
  currently_employed: boolean;
}

interface EditableEducation {
  institution: string;
  credential: string;
  field_of_study: string;
  start_year: string;
  end_year: string;
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function toIsoDate(dateStr: string): string {
  if (!dateStr) return new Date().toISOString();
  if (dateStr.includes("T")) return dateStr;
  return `${dateStr}T00:00:00Z`;
}

export function ProfileScreen({
  profile,
  resumes,
  token,
  onSaved,
  onNotice,
}: ProfileScreenProps) {
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [headline, setHeadline] = useState(profile?.headline ?? "");
  const [summary, setSummary] = useState(profile?.summary ?? "");
  const [skillsText, setSkillsText] = useState(
    profile?.skills.map((s) => s.name).join(", ") ?? "",
  );

  // Target roles & preferences
  const [targetTitles, setTargetTitles] = useState<string[]>(
    profile?.target_titles ?? [],
  );
  const [titleInput, setTitleInput] = useState("");
  const [targetLocations, setTargetLocations] = useState<string[]>(
    profile?.target_locations ?? [],
  );
  const [locationInput, setLocationInput] = useState("");
  const [targetRegions, setTargetRegions] = useState<string[]>(
    profile?.target_regions ?? [],
  );
  const [regionInput, setRegionInput] = useState("");
  const [workplaceTypes, setWorkplaceTypes] = useState<WorkplaceType[]>(
    profile?.workplace_types ?? [],
  );
  const [employmentTypes, setEmploymentTypes] = useState<EmploymentType[]>(
    profile?.employment_types ?? [],
  );
  const [targetJobDescription, setTargetJobDescription] = useState(
    profile?.target_job_description ?? "",
  );

  // Links
  const [githubUrl, setGithubUrl] = useState(profile?.github_url ?? "");
  const [linkedinUrl, setLinkedinUrl] = useState(profile?.linkedin_url ?? "");
  const [portfolioUrl, setPortfolioUrl] = useState(profile?.portfolio_url ?? "");

  // Experience & Education
  const [experiences, setExperiences] = useState<EditableExperience[]>(
    profile?.experiences.map((exp) => ({
      employer: exp.employer,
      title: exp.title,
      location: exp.location ?? "",
      description: exp.description ?? "",
      start_date: toDateInputValue(exp.start_date),
      end_date: toDateInputValue(exp.end_date),
      currently_employed: exp.currently_employed,
    })) ?? [],
  );
  const [education, setEducation] = useState<EditableEducation[]>(
    profile?.education.map((edu) => ({
      institution: edu.institution,
      credential: edu.credential,
      field_of_study: edu.field_of_study ?? "",
      start_year: edu.start_year ? String(edu.start_year) : "",
      end_year: edu.end_year ? String(edu.end_year) : "",
    })) ?? [],
  );

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [reviewResumeId, setReviewResumeId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  function applyExtractionToProfile(extraction: ResumeExtraction) {
    if (extraction.full_name?.value && !fullName) {
      setFullName(extraction.full_name.value);
    }
    if (extraction.headline?.value) {
      setHeadline(extraction.headline.value);
    }
    if (extraction.summary?.value) {
      setSummary(extraction.summary.value);
    }
    if (extraction.skills.length > 0) {
      const existing = skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const merged = [...existing];
      for (const skill of extraction.skills) {
        if (!merged.some((m) => m.toLowerCase() === skill.name.toLowerCase())) {
          merged.push(skill.name);
        }
      }
      setSkillsText(merged.join(", "));
    }
    if (extraction.target_titles.length > 0) {
      setTargetTitles((prev) => {
        const next = [...prev];
        for (const t of extraction.target_titles) {
          if (!next.some((item) => item.toLowerCase() === t.value.toLowerCase())) {
            next.push(t.value);
          }
        }
        return next;
      });
    }
    onNotice("Extracted facts applied to your profile form. Click Save to persist.");
  }

  function addTag(
    value: string,
    list: string[],
    setter: (next: string[]) => void,
    clear: () => void,
  ) {
    const trimmed = value.trim();
    if (!trimmed || list.some((i) => i.toLowerCase() === trimmed.toLowerCase())) {
      clear();
      return;
    }
    setter([...list, trimmed]);
    clear();
  }

  function toggleWorkplace(type: WorkplaceType) {
    setWorkplaceTypes((prev) =>
      prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type],
    );
  }

  function toggleEmployment(type: EmploymentType) {
    setEmploymentTypes((prev) =>
      prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type],
    );
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      await apiRequest<Profile>("/profile", token, {
        method: "PUT",
        body: JSON.stringify({
          expected_version: profile?.version ?? null,
          full_name: fullName,
          headline: headline || null,
          summary: summary || null,
          target_titles: targetTitles,
          target_locations: targetLocations,
          target_regions: targetRegions,
          employment_types: employmentTypes,
          workplace_types: workplaceTypes,
          target_job_description: targetJobDescription || null,
          github_url: githubUrl || null,
          linkedin_url: linkedinUrl || null,
          portfolio_url: portfolioUrl || null,
          skills: skillsText
            .split(",")
            .map((name) => name.trim())
            .filter(Boolean)
            .map((name) => {
              const existing = profile?.skills.find(
                (skill) => skill.name.toLowerCase() === name.toLowerCase(),
              );
              return {
                name,
                proficiency: existing?.proficiency ?? null,
                years_experience: existing?.years_experience ?? null,
              };
            }),
          experiences: experiences
            .filter((exp) => exp.employer.trim() && exp.title.trim() && exp.start_date)
            .map((exp) => ({
              employer: exp.employer.trim(),
              title: exp.title.trim(),
              location: exp.location.trim() || null,
              description: exp.description.trim() || null,
              start_date: toIsoDate(exp.start_date),
              end_date: exp.currently_employed || !exp.end_date ? null : toIsoDate(exp.end_date),
              currently_employed: exp.currently_employed,
            })),
          education: education
            .filter((edu) => edu.institution.trim() && edu.credential.trim())
            .map((edu) => ({
              institution: edu.institution.trim(),
              credential: edu.credential.trim(),
              field_of_study: edu.field_of_study.trim() || null,
              start_year: edu.start_year ? Number(edu.start_year) : null,
              end_year: edu.end_year ? Number(edu.end_year) : null,
            })),
        }),
      });
      onNotice("Candidate profile and search preferences saved.");
      onSaved();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadResumeFile(file: File) {
    if (!token) return;
    const validTypes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!validTypes.includes(file.type) && !/\.(pdf|docx)$/i.test(file.name)) {
      onNotice("Please upload a PDF or DOCX resume file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onNotice("Resume file must be 5 MiB or smaller.");
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      await apiRequest<Resume>("/resumes", token, {
        method: "POST",
        body: formData,
      });
      onNotice(`Uploaded "${file.name}". You can now extract structured facts from it.`);
      onSaved();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Resume upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function extractResume(resumeId: string) {
    if (!token) return;
    setExtractingId(resumeId);
    try {
      await apiRequest(`/resumes/${resumeId}/extract`, token, { method: "POST" });
      onNotice("Resume facts extracted and verified against source quotes.");
      onSaved();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Resume extraction failed.");
    } finally {
      setExtractingId(null);
    }
  }

  async function deleteResume(resumeId: string) {
    if (!token) return;
    try {
      await apiRequest(`/resumes/${resumeId}`, token, { method: "DELETE" });
      onNotice("Resume deleted from your workspace.");
      onSaved();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not delete resume.");
    }
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void uploadResumeFile(file);
  }

  return (
    <>
      <PageHeader
        eyebrow="Candidate context"
        title="My Profile &amp; Preferences"
        subtitle="Your experience, target roles, work arrangement, regions, links, and resume evidence."
      />

      <div className="profile-layout">
        <Card className="profile-card">
          <div className="profile-top">
            <span className="profile-avatar">
              <AppIcon name="profile" size={28} />
            </span>
            <div>
              <h2>{profile?.headline || profile?.full_name || "Candidate profile"}</h2>
              <p>
                {profile
                  ? `Profile version ${profile.version}`
                  : "Set up your context so opportunity discovery and outreach match your goals."}
              </p>
            </div>
            {profile && <Badge tone="success">Active v{profile.version}</Badge>}
          </div>

          <form className="workspace-form" onSubmit={saveProfile}>
            <div className="form-section-title full-span">
              <span>01</span>
              <strong>Basic Information</strong>
            </div>

            <label className="field-label">
              Full name
              <input
                required
                maxLength={200}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
              />
            </label>

            <label className="field-label">
              Headline
              <input
                maxLength={300}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Senior Backend Engineer"
              />
            </label>

            <label className="field-label full-span">
              Professional summary
              <textarea
                maxLength={10000}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="A concise, factual overview of your background and what you build."
              />
            </label>

            <label className="field-label full-span">
              Skills
              <input
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="Python, PostgreSQL, TypeScript, Distributed Systems"
              />
              <small>Separate skills with commas. Existing proficiency levels are preserved.</small>
            </label>

            <div className="form-section-title full-span">
              <span>02</span>
              <strong>Job Search Preferences</strong>
            </div>

            <div className="field-label full-span">
              Work arrangement
              <div className="chip-toggle-group">
                {(Object.keys(WORKPLACE_TYPE_LABELS) as WorkplaceType[]).map((type) => {
                  const active = workplaceTypes.includes(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      className={`chip-toggle ${active ? "active" : ""}`}
                      onClick={() => toggleWorkplace(type)}
                    >
                      {active && <span aria-hidden="true">✓ </span>}
                      {WORKPLACE_TYPE_LABELS[type]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field-label full-span">
              Employment type
              <div className="chip-toggle-group">
                {(Object.keys(EMPLOYMENT_TYPE_LABELS) as EmploymentType[]).map((type) => {
                  const active = employmentTypes.includes(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      className={`chip-toggle ${active ? "active" : ""}`}
                      onClick={() => toggleEmployment(type)}
                    >
                      {active && <span aria-hidden="true">✓ </span>}
                      {EMPLOYMENT_TYPE_LABELS[type]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field-label">
              Target job titles
              <div className="tag-input-row">
                <input
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag(titleInput, targetTitles, setTargetTitles, () => setTitleInput(""));
                    }
                  }}
                  placeholder="e.g. Staff Engineer"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    addTag(titleInput, targetTitles, setTargetTitles, () => setTitleInput(""))
                  }
                >
                  Add
                </Button>
              </div>
              {targetTitles.length > 0 && (
                <div className="tag-list">
                  {targetTitles.map((t) => (
                    <span key={t} className="skill-tag removable-tag">
                      {t}
                      <button
                        type="button"
                        aria-label={`Remove ${t}`}
                        onClick={() =>
                          setTargetTitles((prev) => prev.filter((item) => item !== t))
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="field-label">
              Target regions / countries
              <div className="tag-input-row">
                <input
                  value={regionInput}
                  onChange={(e) => setRegionInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag(regionInput, targetRegions, setTargetRegions, () =>
                        setRegionInput(""),
                      );
                    }
                  }}
                  placeholder="e.g. India, United States, Europe"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    addTag(regionInput, targetRegions, setTargetRegions, () =>
                      setRegionInput(""),
                    )
                  }
                >
                  Add
                </Button>
              </div>
              {targetRegions.length > 0 && (
                <div className="tag-list">
                  {targetRegions.map((r) => (
                    <span key={r} className="skill-tag removable-tag">
                      {r}
                      <button
                        type="button"
                        aria-label={`Remove ${r}`}
                        onClick={() =>
                          setTargetRegions((prev) => prev.filter((item) => item !== r))
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="field-label full-span">
              Preferred cities / locations
              <div className="tag-input-row">
                <input
                  value={locationInput}
                  onChange={(e) => setLocationInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag(locationInput, targetLocations, setTargetLocations, () =>
                        setLocationInput(""),
                      );
                    }
                  }}
                  placeholder="e.g. Bengaluru, London, San Francisco"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    addTag(locationInput, targetLocations, setTargetLocations, () =>
                      setLocationInput(""),
                    )
                  }
                >
                  Add
                </Button>
              </div>
              {targetLocations.length > 0 && (
                <div className="tag-list">
                  {targetLocations.map((loc) => (
                    <span key={loc} className="skill-tag removable-tag">
                      {loc}
                      <button
                        type="button"
                        aria-label={`Remove ${loc}`}
                        onClick={() =>
                          setTargetLocations((prev) => prev.filter((item) => item !== loc))
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <label className="field-label full-span">
              Ideal or sample job description (optional context)
              <textarea
                maxLength={10000}
                value={targetJobDescription}
                onChange={(e) => setTargetJobDescription(e.target.value)}
                placeholder="Paste a sample job description that represents the type of role you want next."
              />
            </label>

            <div className="form-section-title full-span">
              <span>03</span>
              <strong>Candidate Links</strong>
            </div>

            <label className="field-label">
              GitHub URL
              <input
                type="url"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/username"
              />
            </label>

            <label className="field-label">
              LinkedIn URL
              <input
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://linkedin.com/in/username"
              />
            </label>

            <label className="field-label full-span">
              Portfolio / Website URL
              <input
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://yourportfolio.dev"
              />
            </label>

            <div className="form-section-title full-span">
              <span>04</span>
              <strong>Experience</strong>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setExperiences((prev) => [
                    ...prev,
                    {
                      employer: "",
                      title: "",
                      location: "",
                      description: "",
                      start_date: "",
                      end_date: "",
                      currently_employed: false,
                    },
                  ])
                }
              >
                + Add experience
              </Button>
            </div>

            <AnimatePresence>
              {experiences.map((exp, index) => (
                <motion.div
                  key={index}
                  className="nested-card full-span"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                >
                  <div className="nested-card-head">
                    <strong>Experience #{index + 1}</strong>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() =>
                        setExperiences((prev) => prev.filter((_, i) => i !== index))
                      }
                    >
                      Remove
                    </button>
                  </div>
                  <div className="nested-grid">
                    <label className="field-label">
                      Employer
                      <input
                        value={exp.employer}
                        onChange={(e) =>
                          setExperiences((prev) =>
                            prev.map((item, i) =>
                              i === index ? { ...item, employer: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Company name"
                      />
                    </label>
                    <label className="field-label">
                      Role title
                      <input
                        value={exp.title}
                        onChange={(e) =>
                          setExperiences((prev) =>
                            prev.map((item, i) =>
                              i === index ? { ...item, title: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Job title"
                      />
                    </label>
                    <label className="field-label">
                      Start date
                      <input
                        type="date"
                        value={exp.start_date}
                        onChange={(e) =>
                          setExperiences((prev) =>
                            prev.map((item, i) =>
                              i === index ? { ...item, start_date: e.target.value } : item,
                            ),
                          )
                        }
                      />
                    </label>
                    <label className="field-label">
                      End date
                      <input
                        type="date"
                        disabled={exp.currently_employed}
                        value={exp.currently_employed ? "" : exp.end_date}
                        onChange={(e) =>
                          setExperiences((prev) =>
                            prev.map((item, i) =>
                              i === index ? { ...item, end_date: e.target.value } : item,
                            ),
                          )
                        }
                      />
                    </label>
                    <label className="checkbox-inline full-span">
                      <input
                        type="checkbox"
                        checked={exp.currently_employed}
                        onChange={(e) =>
                          setExperiences((prev) =>
                            prev.map((item, i) =>
                              i === index
                                ? { ...item, currently_employed: e.target.checked }
                                : item,
                            ),
                          )
                        }
                      />
                      <span>I currently work here</span>
                    </label>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            <div className="form-section-title full-span">
              <span>05</span>
              <strong>Education</strong>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setEducation((prev) => [
                    ...prev,
                    {
                      institution: "",
                      credential: "",
                      field_of_study: "",
                      start_year: "",
                      end_year: "",
                    },
                  ])
                }
              >
                + Add education
              </Button>
            </div>

            <AnimatePresence>
              {education.map((edu, index) => (
                <motion.div
                  key={index}
                  className="nested-card full-span"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                >
                  <div className="nested-card-head">
                    <strong>Education #{index + 1}</strong>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() =>
                        setEducation((prev) => prev.filter((_, i) => i !== index))
                      }
                    >
                      Remove
                    </button>
                  </div>
                  <div className="nested-grid">
                    <label className="field-label">
                      Institution
                      <input
                        value={edu.institution}
                        onChange={(e) =>
                          setEducation((prev) =>
                            prev.map((item, i) =>
                              i === index ? { ...item, institution: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="University or institute"
                      />
                    </label>
                    <label className="field-label">
                      Degree / Credential
                      <input
                        value={edu.credential}
                        onChange={(e) =>
                          setEducation((prev) =>
                            prev.map((item, i) =>
                              i === index ? { ...item, credential: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="e.g. B.Tech in Computer Science"
                      />
                    </label>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            <div className="form-actions">
              <span className="muted">
                All profile updates create a versioned snapshot in your account.
              </span>
              <Button type="submit" variant="primary" loading={saving}>
                {saving
                  ? "Saving…"
                  : profile
                    ? "Save profile & preferences"
                    : "Create profile"}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="profile-card resume-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Resume library</span>
              <h3>Resumes &amp; extracted facts</h3>
            </div>
            <Badge tone={resumes.length > 0 ? "success" : "neutral"}>
              {resumes.length} uploaded
            </Badge>
          </div>

          <label
            className={`upload-dropzone ${dragActive ? "drag-active" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
          >
            <input
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadResumeFile(file);
                e.target.value = "";
              }}
            />
            <span className="upload-icon">
              <AppIcon name="profile" size={22} />
            </span>
            <strong>
              {uploading ? "Uploading and parsing…" : "Drop your PDF or DOCX resume here"}
            </strong>
            <span>or click to browse · max 5 MiB</span>
          </label>

          <div className="list-stack resume-list">
            {resumes.map((resume) => (
              <div className="list-card" key={resume.id}>
                <span className="list-icon">
                  <AppIcon name="profile" />
                </span>
                <div className="list-main">
                  <strong>{resume.file_name}</strong>
                  <span>
                    {(resume.size_bytes / 1024).toFixed(1)} KB · Uploaded{" "}
                    {new Date(resume.uploaded_at).toLocaleDateString()}
                  </span>
                </div>
                {resume.extraction_version ? (
                  <>
                    <Badge tone="success">Extracted v{resume.extraction_version}</Badge>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setReviewResumeId(resume.id)}
                    >
                      Review facts
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={extractingId === resume.id}
                    onClick={() => void extractResume(resume.id)}
                  >
                    Extract facts
                  </Button>
                )}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => void deleteResume(resume.id)}
                  aria-label={`Delete ${resume.file_name}`}
                >
                  Delete
                </button>
              </div>
            ))}
            {resumes.length === 0 && (
              <p className="muted resume-empty-note">
                No resumes uploaded yet. Upload a resume to extract verifiable career facts.
              </p>
            )}
          </div>
        </Card>
      </div>

      <ResumeFactReviewModal
        open={reviewResumeId !== null}
        resumeId={reviewResumeId}
        token={token}
        onClose={() => setReviewResumeId(null)}
        onSaved={onSaved}
        onApplyToProfile={applyExtractionToProfile}
        onNotice={onNotice}
      />
    </>
  );
}
