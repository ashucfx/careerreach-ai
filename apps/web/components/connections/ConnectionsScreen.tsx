"use client";

import { useState } from "react";

import { AppIcon, Badge, Button, Card, Modal, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import type { GmailStatus, Integration } from "@/lib/types";

export interface ConnectionsScreenProps {
  gmail: GmailStatus | null;
  research: Integration | null;
  token: string | null;
  busy: boolean;
  onRefresh: () => void;
  onNotice: (message: string) => void;
  onAccountDeleted: () => void;
}

export function ConnectionsScreen({
  gmail,
  research,
  token,
  busy,
  onRefresh,
  onNotice,
  onAccountDeleted,
}: ConnectionsScreenProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function exportData() {
    if (!token) return;
    setExporting(true);
    try {
      const payload = await apiRequest<unknown>("/auth/export", token);
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `careerreach-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      onNotice("Your account data export has been downloaded.");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not export account data.");
    } finally {
      setExporting(false);
    }
  }

  async function deleteAccount() {
    if (!token) return;
    setDeleting(true);
    try {
      await apiRequest("/auth/account", token, { method: "DELETE" });
      setConfirmDelete(false);
      onAccountDeleted();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not delete account.");
    } finally {
      setDeleting(false);
    }
  }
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
            Connect securely with Google to send approved outreach from your mailbox
            and sync recruiter replies to your workspace.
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
                {gmail?.configured ? "Connect Gmail" : "Email setup unavailable"}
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
              {research?.configured ? "Available" : "Unavailable"}
            </Badge>
          </div>
          <h3>Web &amp; Contact Research</h3>
          <p>
            Search public hiring signals and relevant contacts with evidence links
            retained in your workspace.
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

        <Card className="integration-card danger-zone">
          <div className="integration-card-top">
            <span className="integration-icon large">
              <AppIcon name="profile" size={24} />
            </span>
            <Badge tone="neutral">Self-service</Badge>
          </div>
          <h3>Account Data &amp; Privacy</h3>
          <p>
            Download a JSON copy of your profile, resumes, saved jobs, and campaigns,
            or permanently disable your account.
          </p>
          <div className="heading-actions">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={exporting}
              onClick={() => void exportData()}
            >
              Export my data
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setConfirmDelete(true)}
            >
              Delete account
            </Button>
          </div>
        </Card>
      </div>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        eyebrow="Account deletion"
        title="Delete your CareerReach account?"
      >
        <p className="muted">
          This will disable your candidate account and revoke all active sessions. This
          action cannot be undone from the workspace.
        </p>
        <div className="modal-actions">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setConfirmDelete(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={deleting}
            onClick={() => void deleteAccount()}
          >
            Yes, delete my account
          </Button>
        </div>
      </Modal>
    </>
  );
}
