"use client";

import { useReducedMotion, type Transition, type Variants } from "framer-motion";

export const springTransition: Transition = {
  type: "spring",
  stiffness: 320,
  damping: 28,
  mass: 0.9,
};

export const snappySpring: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const gentleSpring: Transition = {
  type: "spring",
  stiffness: 220,
  damping: 26,
  mass: 1,
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.24,
      ease: [0.22, 1, 0.36, 1],
    },
  },
  exit: {
    opacity: 0,
    transition: {
      duration: 0.16,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

export const slideUp: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: springTransition,
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: {
      duration: 0.16,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

export const slideRight: Variants = {
  hidden: { opacity: 0, x: -16 },
  visible: {
    opacity: 1,
    x: 0,
    transition: springTransition,
  },
  exit: {
    opacity: 0,
    x: 12,
    transition: {
      duration: 0.16,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.03,
    },
  },
  exit: {
    opacity: 0,
    transition: {
      staggerChildren: 0.03,
      staggerDirection: -1,
    },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: springTransition,
  },
  exit: {
    opacity: 0,
    y: 6,
    transition: {
      duration: 0.14,
    },
  },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: snappySpring,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    transition: {
      duration: 0.14,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

export const pageTransition: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: gentleSpring,
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: {
      duration: 0.18,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

const instantFade: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.01 } },
  exit: { opacity: 0, transition: { duration: 0.01 } },
};

export interface AnimationSuite {
  prefersReducedMotion: boolean;
  fadeIn: Variants;
  slideUp: Variants;
  slideRight: Variants;
  staggerContainer: Variants;
  staggerItem: Variants;
  scaleIn: Variants;
  pageTransition: Variants;
  springTransition: Transition;
  snappySpring: Transition;
  gentleSpring: Transition;
}

export function useAnimations(): AnimationSuite {
  const prefersReducedMotion = Boolean(useReducedMotion());

  if (prefersReducedMotion) {
    return {
      prefersReducedMotion: true,
      fadeIn: instantFade,
      slideUp: instantFade,
      slideRight: instantFade,
      staggerContainer: instantFade,
      staggerItem: instantFade,
      scaleIn: instantFade,
      pageTransition: instantFade,
      springTransition: { duration: 0.01 },
      snappySpring: { duration: 0.01 },
      gentleSpring: { duration: 0.01 },
    };
  }

  return {
    prefersReducedMotion: false,
    fadeIn,
    slideUp,
    slideRight,
    staggerContainer,
    staggerItem,
    scaleIn,
    pageTransition,
    springTransition,
    snappySpring,
    gentleSpring,
  };
}
