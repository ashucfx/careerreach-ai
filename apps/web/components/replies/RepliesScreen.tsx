"use client";

import { useState } from "react";

import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/constants";
import type { Category, InboxSummary, Message } from "@/lib/types";

export interface RepliesScreenProps {
  messages: Message[];
  summary: InboxSummary | null;
  busy: boolean;
  onSync: () => void;
  onClassify: () => void;
  onFeedback: (message: Message, category: Category) => void;
}

function categoryTone(category: Category) {
  if (category === "positive_interest" || category === "referral") return "success";
  if (category === "request_information") return "info";
  if (category === "not_interested") return "error";
  if (category === "unclear" || category === "out_of_office") return "warning";
  return "neutral";
}

export function RepliesScreen({
  messages,
  summary,
  busy,
  onSync,
  onClassify,
  onFeedback,
}: RepliesScreenProps) {
  const [selected, setSelected] = useState<Record<string, Category>>({});

  return (
    <>
      <PageHeader
        eyebrow="Replies &amp; outcomes"
        title="Conversations, with context."
        subtitle="Sync replies, inspect supporting quotes, and correct labels to keep your pipeline accurate."
        right={
          <div className="heading-actions">
            <Button variant="secondary" disabled={busy} onClick={onSync}>
              ↻ Sync Gmail
            </Button>
            <Button variant="primary" disabled={busy} onClick={onClassify}>
              Classify replies
            </Button>
          </div>
        }
      />

      <div className="inbox-stat-strip">
        {(
          [
            ["Messages", summary?.total_messages ?? 0],
            ["Classified", summary?.classified_messages ?? 0],
            ["Need review", summary?.unclassified_messages ?? 0],
            ["Corrections saved", summary?.feedback_count ?? 0],
          ] as const
        ).map(([label, value]) => (
          <div className="inbox-stat" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      {messages.length ? (
        <div className="inbox-list">
          {messages.map((message) => {
            const effectiveCategory =
              selected[message.provider_message_id] ??
              message.feedback_category ??
              message.classification?.category ??
              "unclear";

            return (
              <Card className="message-card" key={message.provider_message_id}>
                <div className="message-main">
                  <span className="message-avatar">
                    {(message.sender ?? "?").slice(0, 1).toUpperCase()}
                  </span>
                  <div className="message-body">
                    <div className="message-heading">
                      <div>
                        <strong>{message.subject || "(No subject)"}</strong>
                        <span>{message.sender ?? "Unknown sender"}</span>
                      </div>
                      <span className="message-date">
                        {message.received_at
                          ? new Date(message.received_at).toLocaleString()
                          : ""}
                      </span>
                    </div>

                    <p className="message-snippet">{message.snippet}</p>

                    {message.classification && (
                      <>
                        <div className="classification-meta">
                          <Badge tone={categoryTone(message.classification.category)}>
                            {CATEGORY_LABELS[message.classification.category]}
                          </Badge>
                          <span>
                            {Math.round(message.classification.confidence * 100)}% confidence
                          </span>
                          <span>· Urgency: {message.classification.urgency}</span>
                        </div>

                        {message.classification.evidence_quotes.length > 0 && (
                          <div className="evidence-box">
                            <span className="evidence-mark">“</span>
                            <span>{message.classification.evidence_quotes[0]}</span>
                          </div>
                        )}

                        <p className="suggested-next">
                          Suggested next step:
                          <strong>{message.classification.suggested_next_step}</strong>
                        </p>
                      </>
                    )}

                    {message.feedback_category && (
                      <span className="feedback-saved">
                        ✓ Corrected to {CATEGORY_LABELS[message.feedback_category]}
                      </span>
                    )}

                    <div className="feedback-row">
                      <label>
                        Correct classification
                        <select
                          value={effectiveCategory}
                          onChange={(e) =>
                            setSelected((prev) => ({
                              ...prev,
                              [message.provider_message_id]: e.target.value as Category,
                            }))
                          }
                        >
                          {CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {CATEGORY_LABELS[cat]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => onFeedback(message, effectiveCategory)}
                      >
                        Save label
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <EmptyState
            title="No synced replies yet"
            description="Connect Gmail in Connections and click Sync Gmail to bring recruiter conversations here."
            icon="inbox"
          />
        </Card>
      )}
    </>
  );
}
