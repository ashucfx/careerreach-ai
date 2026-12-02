"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

import { AppIcon } from "./AppIcon";

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: string;
  action?: ReactNode;
}

export function EmptyState({
  title,
  description,
  icon = "jobs",
  action,
}: EmptyStateProps) {
  return (
    <motion.div
      className="empty-container"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
    >
      <div className="empty-state">
        <motion.span
          className="empty-orbit"
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <AppIcon name={icon} size={24} />
        </motion.span>
        <h3>{title}</h3>
        <p>{description}</p>
        {action && <div className="empty-action">{action}</div>}
      </div>
    </motion.div>
  );
}
