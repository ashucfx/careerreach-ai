"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

export type BadgeTone = "success" | "warning" | "error" | "info" | "neutral";

export interface BadgeProps {
  tone?: BadgeTone;
  pulse?: boolean;
  children: ReactNode;
  className?: string;
}

const toneStyles: Record<BadgeTone, { color: string; background: string; border: string }> = {
  success: { color: "#047857", background: "#ecfdf5", border: "#a7f3d0" },
  warning: { color: "#b45309", background: "#fffbeb", border: "#fde68a" },
  error: { color: "#b91c1c", background: "#fef2f2", border: "#fecaca" },
  info: { color: "#1d5eff", background: "#eff6ff", border: "#bfdbfe" },
  neutral: { color: "#475569", background: "#f1f5f9", border: "#cbd5e1" },
};

export function Badge({
  tone = "neutral",
  pulse = false,
  children,
  className = "",
}: BadgeProps) {
  const style = toneStyles[tone];
  return (
    <span
      className={`ui-badge ${className}`.trim()}
      style={{
        color: style.color,
        background: style.background,
        borderColor: style.border,
      }}
    >
      {pulse && (
        <motion.span
          className="ui-badge-dot"
          style={{ background: style.color }}
          animate={{ scale: [1, 1.35, 1], opacity: [1, 0.55, 1] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
      {children}
    </span>
  );
}
