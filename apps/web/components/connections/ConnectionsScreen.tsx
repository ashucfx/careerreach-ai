"use client";

import { AppIcon, Badge, Button, Card, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import type { GmailStatus, Integration } from "@/lib/types";

export interface ConnectionsScreenProps {
  gmail: GmailStatus | null;
  research: Integration | null;
  token: string | null;
  busy: boolean;
  onRefresh: () => void;
  onNotice: (message: string) => void;
}

export function ConnectionsScreen({
  gmail,
  research,
  token,
  busy,
  onRefresh,
  onNotice,
}: ConnectionsScreenProps) {
  async function connectGmail() {
    if (!token) return;
    try {
      const result = await apiRequest<{ authorization_url: string }>(
        "/integrations/google-mail/authorize",
        token,
      );
      window.open(result.authorization_url, "_blank", "noopener,noreferrer");
      onNotice("Complete Gmail authorization in the opened window, then refresh.");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not start Gmail OAuth.");
    }
  }

  async function disconnectGmail() {
    if (!token) return;
    try {
      await apiRequest("/integrations/google-mail", token, { method: "DELETE" });
      onNotice("Gmail disconnected.");
      onRefresh();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not disconnect Gmail.");
    }
  }

  async function syncGmail() {
    if (!token) return;
    try {
      await apiRequest("/integrations/google-mail/sync", token, { method: "POST" });
      onNotice("Gmail sync completed.");
      onRefresh();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Gmail sync failed.");
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Account connections"
        title="Connected tools &amp; channels"
        subtitle="Connect your email to send approved outreach and track recruiter replies."
      />

      <div className="integration-grid">
        <Card className="integration-card">
          <div className="integration-card-top">
            <span className="integration-icon large">
              <AppIcon name="inbox" size={24} />
            </span>
            <Badge tone={gmail?.connected ? "success" : "neutral"}>
              {gmail?.connected ? "Connected" : "Not connected"}
            </Badge>
          </div>
          <h3>Google Mail (Gmail)</h3>
          <p>
            Send approved candidate outreach directly from your own email address and
            sync replies into your workspace.
          </p>
          <div className="integration-permissions">
            <span>Status</span>
            <small>{gmail?.email ?? gmail?.message ?? "Checking status…"}</small>
          </div>
          <div className="heading-actions">
            {gmail?.connected ? (
              <>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void syncGmail()}
                >
                  Sync inbox
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void disconnectGmail()}
                >
                  Disconnect
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={busy || !gmail?.configured}
                onClick={() => void connectGmail()}
              >
                {gmail?.configured ? "Connect Gmail" : "OAuth credentials needed"}
              </Button>
            )}
          </div>
        </Card>

        <Card className="integration-card">
          <div className="integration-card-top">
            <span className="integration-icon large">
              <AppIcon name="company" size={24} />
            </span>
            <Badge tone={research?.configured ? "info" : "neutral"}>
              {research?.configured ? "Configured" : "Not configured"}
            </Badge>
          </div>
          <h3>Web &amp; Contact Research</h3>
          <p>
            Discover public hiring contacts and company context with retained source
            URLs and capture timestamps.
          </p>
          <div className="integration-permissions">
            <span>Status</span>
            <small>{research?.message ?? "Checking provider status…"}</small>
          </div>
        </Card>

        <div className="integration-note">
          <span className="note-shield">✓</span>
          <div>
            <strong>Privacy &amp; approval guardrails</strong>
            <p>
              OAuth tokens are encrypted at rest. CareerReach never sends initial or
              follow-up emails without your explicit approval.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
