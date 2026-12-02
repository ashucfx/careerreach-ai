"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

export interface PageHeaderProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  right?: ReactNode;
}

export function PageHeader({ eyebrow, title, subtitle, right }: PageHeaderProps) {
  return (
    <motion.div
      className="page-heading"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {right}
    </motion.div>
  );
}
