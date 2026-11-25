"use client";

import { animate, motion } from "framer-motion";
import { useEffect, useState } from "react";

import { AppIcon } from "./AppIcon";

export interface MetricCardProps {
  label: string;
  value: string | number;
  detail: string;
  icon: string;
  tint: "blue" | "teal" | "violet" | "amber";
  onClick?: () => void;
}

export function MetricCard({
  label,
  value,
  detail,
  icon,
  tint,
  onClick,
}: MetricCardProps) {
  const numeric = typeof value === "number" ? value : null;
  const [displayValue, setDisplayValue] = useState<number>(numeric ?? 0);

  useEffect(() => {
    if (numeric === null) return;
    const controls = animate(0, numeric, {
      duration: 0.65,
      ease: [0.22, 1, 0.36, 1],
      onUpdate(latest) {
        setDisplayValue(Math.round(latest));
      },
    });
    return () => controls.stop();
  }, [numeric]);

  return (
    <motion.article
      className={`metric-card ${onClick ? "metric-card-clickable" : ""}`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2, boxShadow: "0 10px 24px rgba(11, 22, 40, 0.08)" }}
      transition={{ duration: 0.2 }}
      onClick={onClick}
    >
      <div className={`metric-icon ${tint}`}>
        <AppIcon name={icon} />
      </div>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">
        {numeric !== null ? displayValue : value}
      </strong>
      <span className="metric-detail">{detail}</span>
    </motion.article>
  );
}
