"use client";

import { useEffect, useState } from "react";

import { Badge, Button, Modal } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import type { ResumeDocument, ResumeExtraction } from "@/lib/types";

export interface ResumeFactReviewModalProps {
  open: boolean;
  resumeId: string | null;
  token: string | null;
  onClose: () => void;
  onSaved: () => void;
  onApplyToProfile: (extraction: ResumeExtraction) => void;
  onNotice: (message: string) => void;
}

export function ResumeFactReviewModal({
  open,
  resumeId,
  token,
  onClose,
  onSaved,
  onApplyToProfile,
  onNotice,
}: ResumeFactReviewModalProps) {
  const [doc, setDoc] = useState<ResumeDocument | null>(null);
  const [draft, setDraft] = useState<ResumeExtraction | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !resumeId || !token) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const result = await apiRequest<ResumeDocument>(`/resumes/${resumeId}`, token);
        if (!cancelled) {
          setDoc(result);
          setDraft(result.extraction);
        }
      } catch (error) {
        if (!cancelled) {
          onNotice(
            error instanceof Error ? error.message : "Could not load resume facts.",
          );
          onClose();
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, resumeId, token, onClose, onNotice]);

  async function saveReviewedFacts() {
    if (!token || !resumeId || !draft) return;
    setSaving(true);
    try {
      await apiRequest<ResumeDocument>(`/resumes/${resumeId}/extraction`, token, {
        method: "PUT",
        body: JSON.stringify(draft),
      });
      onNotice("Reviewed resume facts saved.");
      onSaved();
      onClose();
    } catch (error) {
      onNotice(
        error instanceof Error ? error.message : "Could not save reviewed facts.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Extracted resume facts"
      title={doc?.file_name ?? "Review extracted facts"}
    >
      {loading && <p className="muted">Loading extracted facts and source quotes…</p>}

      {!loading && !draft && (
        <p className="muted">
          No facts have been extracted from this resume yet. Click Extract facts first.
        </p>
      )}

      {!loading && draft && (
        <div className="fact-review-stack">
          <p className="muted">
            Review or remove any extracted facts before saving or applying them to your
            candidate profile. Every item shows its exact source quote from your resume.
          </p>

          {draft.full_name && (
            <div className="fact-card">
              <div className="fact-card-head">
                <strong>Full name: {draft.full_name.value}</strong>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setDraft({ ...draft, full_name: null })}
                >
                  Remove
                </button>
              </div>
              <small className="fact-quote">“{draft.full_name.source_quote}”</small>
            </div>
          )}

          {draft.headline && (
            <div className="fact-card">
              <div className="fact-card-head">
                <strong>Headline: {draft.headline.value}</strong>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setDraft({ ...draft, headline: null })}
                >
                  Remove
                </button>
              </div>
              <small className="fact-quote">“{draft.headline.source_quote}”</small>
            </div>
          )}

          {draft.summary && (
            <div className="fact-card">
              <div className="fact-card-head">
                <strong>Summary</strong>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setDraft({ ...draft, summary: null })}
                >
                  Remove
                </button>
              </div>
              <p className="fact-value">{draft.summary.value}</p>
              <small className="fact-quote">“{draft.summary.source_quote}”</small>
            </div>
          )}

          {draft.skills.length > 0 && (
            <div className="fact-section">
              <div className="fact-section-head">
                <strong>Skills ({draft.skills.length})</strong>
                <Badge tone="info">Click × to remove</Badge>
              </div>
              <div className="tag-list">
                {draft.skills.map((skill, idx) => (
                  <span
                    key={`${skill.name}-${idx}`}
                    className="skill-tag removable-tag"
                    title={`Source: "${skill.source_quote}"`}
                  >
                    {skill.name}
                    <button
                      type="button"
                      aria-label={`Remove ${skill.name}`}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          skills: draft.skills.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {draft.experiences.length > 0 && (
            <div className="fact-section">
              <strong>Experiences ({draft.experiences.length})</strong>
              {draft.experiences.map((exp, idx) => (
                <div className="fact-card" key={`${exp.employer}-${idx}`}>
                  <div className="fact-card-head">
                    <strong>
                      {exp.title} · {exp.employer}
                    </strong>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          experiences: draft.experiences.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                  <small className="fact-quote">“{exp.source_quote}”</small>
                </div>
              ))}
            </div>
          )}

          {draft.education.length > 0 && (
            <div className="fact-section">
              <strong>Education ({draft.education.length})</strong>
              {draft.education.map((edu, idx) => (
                <div className="fact-card" key={`${edu.institution}-${idx}`}>
                  <div className="fact-card-head">
                    <strong>
                      {edu.credential} · {edu.institution}
                    </strong>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          education: draft.education.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                  <small className="fact-quote">“{edu.source_quote}”</small>
                </div>
              ))}
            </div>
          )}

          <div className="modal-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                onApplyToProfile(draft);
                onClose();
              }}
            >
              Apply to profile form
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={saving}
              onClick={() => void saveReviewedFacts()}
            >
              Save reviewed facts
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
