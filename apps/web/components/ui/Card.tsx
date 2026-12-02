"use client";

import { motion, type HTMLMotionProps } from "framer-motion";
import type { ReactNode } from "react";

export interface CardProps extends Omit<HTMLMotionProps<"section">, "children"> {
  interactive?: boolean;
  children: ReactNode;
}

export function Card({
  interactive = false,
  className = "",
  children,
  ...props
}: CardProps) {
  return (
    <motion.section
      whileHover={
        interactive
          ? { y: -2, boxShadow: "0 10px 28px rgba(11, 22, 40, 0.09)" }
          : undefined
      }
      transition={{ duration: 0.2 }}
      className={`surface-card ${className}`.trim()}
      {...props}
    >
      {children}
    </motion.section>
  );
}
