"use client";

import type { User } from "@/lib/types";

export interface TopbarProps {
  sectionLabel: string;
  query: string;
  user: User | null;
  refreshing?: boolean;
  onQueryChange: (query: string) => void;
  onSignOut: () => void;
  onNotice: (message: string) => void;
}

export function Topbar({
  sectionLabel,
  query,
  user,
  refreshing = false,
  onQueryChange,
  onSignOut,
  onNotice,
}: TopbarProps) {
  return (
    <header className="topbar">
      <div className="breadcrumbs">
        <span>CareerReach</span>
        <span className="crumb-sep">/</span>
        <strong>{sectionLabel}</strong>
        {refreshing && <span className="refresh-pill">Syncing…</span>}
      </div>

      <div className="topbar-actions">
        <label className="search-box">
          <span aria-hidden="true">⌕</span>
          <input
            aria-label="Search workspace"
            placeholder="Search jobs, contacts, replies"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
          <kbd>⌘ K</kbd>
        </label>

        <button
          type="button"
          className="icon-button"
          aria-label="Notifications"
          onClick={() => onNotice("You’re all caught up.")}
          title="Notifications"
        >
          ♧
        </button>

        <button
          type="button"
          className="user-chip"
          onClick={onSignOut}
          title="Sign out"
        >
          <span className="avatar small-avatar">
            {user?.email.slice(0, 1).toUpperCase() ?? "C"}
          </span>
          <span>{user?.email.split("@")[0] ?? "Account"}</span>
          <span className="caret">Sign out</span>
        </button>
      </div>
    </header>
  );
}
