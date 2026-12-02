"use client";

import { AnimatePresence, motion } from "framer-motion";

export interface ToastProps {
  message: string;
  tone?: "info" | "success" | "error";
  onDismiss: () => void;
}

export function Toast({ message, tone = "info", onDismiss }: ToastProps) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          className={`notice-banner notice-tone-${tone}`}
          role={tone === "error" ? "alert" : "status"}
          initial={{ opacity: 0, y: -10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.98 }}
          transition={{ duration: 0.2 }}
        >
          <span>{message}</span>
          <button type="button" aria-label="Dismiss notice" onClick={onDismiss}>
            ×
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
