"use client";

import { motion } from "framer-motion";
import Image from "next/image";

import { AppIcon } from "@/components/ui";
import { NAV_GROUPS, NAVIGATION } from "@/lib/constants";
import type { GmailStatus, InboxSummary, Section, User } from "@/lib/types";

export interface SidebarProps {
  user: User | null;
  section: Section;
  gmail: GmailStatus | null;
  inboxSummary: InboxSummary | null;
  onSectionChange: (section: Section) => void;
}

export function Sidebar({
  user,
  section,
  gmail,
  inboxSummary,
  onSectionChange,
}: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand-lockup">
        <Image
          src="/brand/careerreach-favicon.svg"
          alt="CareerReach AI"
          width={32}
          height={32}
          priority
          unoptimized
        />
        <span>
          CareerReach<span className="brand-ai">AI</span>
        </span>
      </div>

      <div className="workspace-pill">
        <span className="avatar">
          {user?.email.slice(0, 1).toUpperCase() ?? "C"}
        </span>
        <span className="workspace-copy">
          <strong>Candidate workspace</strong>
          <small>{user?.email ?? "Candidate account"}</small>
        </span>
      </div>

      <nav className="main-nav" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div className="nav-group" key={group}>
            <span className="nav-label">{group}</span>
            {NAVIGATION.filter((item) => item.group === group).map((item) => {
              const isSelected = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${isSelected ? "selected" : ""}`}
                  onClick={() => onSectionChange(item.id)}
                  title={item.description}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="nav-active-pill"
                      className="nav-active-bg"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    />
                  )}
                  <AppIcon name={item.icon} />
                  <span>{item.label}</span>
                  {item.id === "replies" && inboxSummary?.unclassified_messages ? (
                    <span className="nav-count">
                      {inboxSummary.unclassified_messages}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="connection-state">
          <span className={`status-dot ${gmail?.connected ? "online" : ""}`} />
          <span>
            {gmail?.connected ? "Gmail connected" : "Connect an email account"}
          </span>
        </div>
        <button
          type="button"
          className="nav-item"
          onClick={() => onSectionChange("connections")}
        >
          <AppIcon name="company" />
          <span>Connections</span>
        </button>
      </div>
    </aside>
  );
}
