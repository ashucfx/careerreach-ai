"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { ReactNode } from "react";

import { Toast } from "@/components/ui";
import { NAVIGATION } from "@/lib/constants";
import type { GmailStatus, InboxSummary, Section, User } from "@/lib/types";

import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export interface AppShellProps {
  section: Section;
  user: User | null;
  gmail: GmailStatus | null;
  inboxSummary: InboxSummary | null;
  query: string;
  notice: string;
  noticeTone?: "info" | "success" | "error";
  refreshing?: boolean;
  onQueryChange: (query: string) => void;
  onSectionChange: (section: Section) => void;
  onSignOut: () => void;
  onDismissNotice: () => void;
  onNotice: (message: string) => void;
  children: ReactNode;
}

export function AppShell({
  section,
  user,
  gmail,
  inboxSummary,
  query,
  notice,
  noticeTone = "info",
  refreshing = false,
  onQueryChange,
  onSectionChange,
  onSignOut,
  onDismissNotice,
  onNotice,
  children,
}: AppShellProps) {
  const activeNav = NAVIGATION.find((item) => item.id === section);

  return (
    <div className="app-shell">
      <Sidebar
        user={user}
        section={section}
        gmail={gmail}
        inboxSummary={inboxSummary}
        onSectionChange={onSectionChange}
      />

      <main className="main-area">
        <Topbar
          sectionLabel={activeNav?.label ?? "Home"}
          query={query}
          user={user}
          refreshing={refreshing}
          onQueryChange={onQueryChange}
          onSignOut={onSignOut}
          onNotice={onNotice}
        />

        <div className="page-content">
          <Toast message={notice} tone={noticeTone} onDismiss={onDismissNotice} />
          <AnimatePresence mode="wait">
            <motion.div
              key={section}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className="page-footer">
          <span>CareerReach AI · Evidence before action</span>
          <span>Workspace data is private to your candidate account</span>
        </footer>
      </main>
    </div>
  );
}
