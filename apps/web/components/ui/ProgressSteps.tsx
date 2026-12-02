"use client";

import { motion } from "framer-motion";

export interface ChecklistStep {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  actionLabel: string;
  onAction: () => void;
}

export interface ProgressStepsProps {
  steps: ChecklistStep[];
}

export function ProgressSteps({ steps }: ProgressStepsProps) {
  const completedCount = steps.filter((s) => s.completed).length;
  const percent = steps.length > 0 ? Math.round((completedCount / steps.length) * 100) : 0;

  return (
    <div className="checklist-wrap">
      <div className="checklist-progress-row">
        <span className="checklist-progress-label">
          {completedCount} of {steps.length} setup steps complete
        </span>
        <strong className="checklist-progress-pct">{percent}%</strong>
      </div>
      <div className="checklist-track">
        <motion.div
          className="checklist-fill"
          initial={{ width: 0 }}
          animate={{ width: `${percent}%` }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <div className="checklist-items">
        {steps.map((step, index) => (
          <motion.div
            key={step.id}
            className={`focus-step ${step.completed ? "step-done" : ""}`}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.05 }}
          >
            <span className={`step-check ${step.completed ? "checked" : ""}`}>
              {step.completed ? "✓" : `0${index + 1}`}
            </span>
            <div>
              <strong>{step.title}</strong>
              <p>{step.description}</p>
            </div>
            <button
              type="button"
              className="arrow-button"
              onClick={step.onAction}
              aria-label={step.actionLabel}
              title={step.actionLabel}
            >
              →
            </button>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
