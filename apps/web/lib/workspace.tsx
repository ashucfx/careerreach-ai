"use client";

import { useMemo, useState } from "react";

import { AuthScreen } from "@/components/auth/AuthScreen";
import { BillingScreen } from "@/components/billing/BillingScreen";
import { ConnectionsScreen } from "@/components/connections/ConnectionsScreen";
import { HomeScreen } from "@/components/home/HomeScreen";
import { AppShell } from "@/components/layout/AppShell";
import { OpportunitiesScreen } from "@/components/opportunities/OpportunitiesScreen";
import { OutreachScreen } from "@/components/outreach/OutreachScreen";
import { ProfileScreen } from "@/components/profile/ProfileScreen";
import { RepliesScreen } from "@/components/replies/RepliesScreen";
import { WorkspaceSkeleton } from "@/components/ui";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspaceData } from "@/hooks/useWorkspaceData";
import { apiRequest } from "@/lib/api";
import type { Category, Message, RunStarted, Section } from "@/lib/types";

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

export function CareerReachWorkspace() {
  const auth = useAuth();
  const data = useWorkspaceData(auth.token, {
    onUserLoaded: auth.setUser,
  });

  const [section, setSection] = useState<Section>("home");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const filteredJobs = useMemo(
    () =>
      data.jobs.filter((job) =>
        `${job.title} ${job.company_name} ${job.location ?? ""}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [data.jobs, query],
  );

  const filteredRecruiters = useMemo(
    () =>
      data.recruiters.filter((item) =>
        `${item.full_name} ${item.title} ${item.company_name}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [data.recruiters, query],
  );

  const filteredCompanies = useMemo(
    () =>
      data.companies.filter((item) =>
        item.company_name.toLowerCase().includes(query.toLowerCase()),
      ),
    [data.companies, query],
  );

  const filteredMessages = useMemo(
    () =>
      data.messages.filter((item) =>
        `${item.sender ?? ""} ${item.subject ?? ""} ${item.snippet}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [data.messages, query],
  );

  async function handleAuthSubmit(email: string, password: string) {
    setNotice("");
    try {
      if (auth.authMode === "register") {
        await auth.register(email, password);
      } else {
        await auth.login(email, password);
      }
      setNotice("You’re signed in. Loading your candidate workspace.");
    } catch {
      // auth.error holds the formatted error message for AuthScreen
    }
  }

  async function handleSignOut() {
    await auth.logout();
    data.reset();
    setSection("home");
    setQuery("");
    setNotice("You’ve signed out.");
  }

  async function runAction(action: () => Promise<string>) {
    setBusy(true);
    setNotice("");
    try {
      const message = await action();
      setNotice(message);
      await data.refresh();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function syncGmail() {
    if (!auth.token) throw new Error("Sign in before syncing Gmail.");
    await apiRequest("/integrations/google-mail/sync", auth.token, {
      method: "POST",
    });
    return "Gmail sync completed.";
  }

  async function classifyInbox() {
    if (!auth.token) throw new Error("Sign in before classifying replies.");
    const run = await apiRequest<RunStarted>("/inbox/classify?limit=20", auth.token, {
      method: "POST",
    });
    return `Reply classification started (reference: ${run.run_id}).`;
  }

  async function submitFeedback(message: Message, category: Category) {
    if (!auth.token) throw new Error("Sign in before saving reply feedback.");
    await apiRequest(
      `/inbox/messages/${encodeURIComponent(message.provider_message_id)}/feedback`,
      auth.token,
      {
        method: "POST",
        body: JSON.stringify({ category }),
      },
    );
    return "Your label correction was saved.";
  }

  if (!auth.token) {
    return (
      <AuthScreen
        authMode={auth.authMode}
        busy={auth.busy}
        error={auth.error}
        notice={notice}
        onToggleMode={auth.toggleAuthMode}
        onSubmit={handleAuthSubmit}
      />
    );
  }

  const activeNotice = notice || data.error || "";

  return (
    <AppShell
      section={section}
      user={auth.user}
      gmail={data.gmailStatus}
      inboxSummary={data.inboxSummary}
      query={query}
      notice={activeNotice}
      noticeTone={data.error && !notice ? "error" : "info"}
      refreshing={data.refreshing}
      onQueryChange={setQuery}
      onSectionChange={(next) => {
        setSection(next);
        setNotice("");
      }}
      onSignOut={() => void handleSignOut()}
      onDismissNotice={() => {
        setNotice("");
        data.clearError();
      }}
      onNotice={setNotice}
    >
      {data.loading ? (
        <WorkspaceSkeleton />
      ) : (
        <>
          {section === "home" && (
            <HomeScreen
              user={auth.user}
              profile={data.profile}
              resumes={data.resumes}
              jobs={data.jobs}
              recruiters={data.recruiters}
              campaigns={data.campaigns}
              inboxSummary={data.inboxSummary}
              gmail={data.gmailStatus}
              researchIntegration={data.researchIntegration}
              onNavigate={setSection}
            />
          )}

          {section === "profile" && (
            <ProfileScreen
              key={data.profile?.version ?? "new"}
              profile={data.profile}
              resumes={data.resumes}
              token={auth.token}
              onSaved={() => void data.refresh()}
              onNotice={setNotice}
            />
          )}

          {section === "opportunities" && (
            <OpportunitiesScreen
              jobs={filteredJobs}
              jobLeads={data.jobLeads}
              recruiters={filteredRecruiters}
              companies={filteredCompanies}
              token={auth.token}
              onSaved={() => void data.refresh()}
              onNotice={setNotice}
            />
          )}

          {section === "outreach" && (
            <OutreachScreen
              campaigns={data.campaigns}
              recruiters={data.recruiters}
              jobs={data.jobs}
              resumes={data.resumes}
              profile={data.profile}
              token={auth.token}
              busy={busy}
              onRefresh={() => void data.refresh()}
              onNotice={setNotice}
              onBusy={setBusy}
            />
          )}

          {section === "replies" && (
            <RepliesScreen
              messages={filteredMessages}
              summary={data.inboxSummary}
              busy={busy}
              onSync={() => void runAction(syncGmail)}
              onClassify={() => void runAction(classifyInbox)}
              onFeedback={(msg, cat) =>
                void runAction(() => submitFeedback(msg, cat))
              }
            />
          )}

          {section === "connections" && (
            <ConnectionsScreen
              gmail={data.gmailStatus}
              research={data.researchIntegration}
              token={auth.token}
              busy={busy}
              onRefresh={() => void data.refresh()}
              onNotice={setNotice}
              onAccountDeleted={() => {
                void handleSignOut();
                setNotice("Your account and candidate workspace data have been deleted.");
              }}
            />
          )}

          {section === "billing" && (
            <BillingScreen
              token={auth.token}
              email={auth.user?.email ?? ""}
              onNotice={setNotice}
            />
          )}
        </>
      )}
    </AppShell>
  );
}
