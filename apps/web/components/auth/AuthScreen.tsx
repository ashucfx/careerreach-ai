"use client";

import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui";
import type { AuthMode } from "@/lib/types";

export interface AuthScreenProps {
  authMode: AuthMode;
  busy: boolean;
  error: string | null;
  notice: string;
  onToggleMode: () => void;
  onSubmit: (email: string, password: string) => Promise<void>;
}

export function AuthScreen({
  authMode,
  busy,
  error,
  notice,
  onToggleMode,
  onSubmit,
}: AuthScreenProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit(email, password);
  }

  const displayMessage = error || notice;
  const isError = Boolean(error);

  return (
    <main className="auth-layout">
      <section className="auth-story">
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <Image
            src="/brand/careerreach-reversed.svg"
            alt="CareerReach AI"
            width={260}
            height={72}
            priority
            unoptimized
          />
        </motion.div>

        <motion.div
          className="auth-story-copy"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08 }}
        >
          <span className="eyebrow light">Career clarity, with context</span>
          <h1>Make your next move with a little more signal.</h1>
          <p>
            Build your career profile, discover relevant roles and hiring contacts,
            prepare evidence-backed outreach, and manage replies in one place.
          </p>
        </motion.div>

        <motion.div
          className="auth-story-foot"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.16 }}
        >
          <span className="pulse-dot" />
          <span>Evidence first · Every action stays in your hands</span>
        </motion.div>
      </section>

      <section className="auth-panel">
        <div className="auth-mobile-logo">
          <Image
            src="/brand/careerreach-primary.svg"
            alt="CareerReach AI"
            width={220}
            height={61}
            unoptimized
          />
        </div>

        <motion.div
          className="auth-card"
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.32 }}
        >
          <span className="eyebrow">Your candidate workspace</span>
          <AnimatePresence mode="wait">
            <motion.div
              key={authMode}
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.18 }}
            >
              <h2>{authMode === "login" ? "Welcome back" : "Create your account"}</h2>
              <p className="muted">
                {authMode === "login"
                  ? "Sign in to continue your job search and outreach."
                  : "Create your private candidate workspace. Use at least 15 characters for your password."}
              </p>
            </motion.div>
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="form-stack">
            <label>
              Email address
              <input
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete={authMode === "login" ? "current-password" : "new-password"}
                minLength={authMode === "register" ? 15 : 1}
                required
                placeholder={authMode === "register" ? "At least 15 characters" : "Enter your password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <Button
              type="submit"
              variant="primary"
              fullWidth
              loading={busy}
            >
              {busy
                ? "Please wait…"
                : authMode === "login"
                  ? "Sign in"
                  : "Create account"}
              {!busy && <span aria-hidden="true">→</span>}
            </Button>
          </form>

          <p className="auth-switch">
            {authMode === "login" ? "New to CareerReach?" : "Already have an account?"}{" "}
            <button type="button" className="text-button" onClick={onToggleMode}>
              {authMode === "login" ? "Create an account" : "Sign in"}
            </button>
          </p>

          <AnimatePresence>
            {displayMessage && (
              <motion.p
                className={`notice${isError ? " notice-error" : ""}`}
                role={isError ? "alert" : "status"}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
              >
                {displayMessage}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.div>

        <p className="auth-legal">
          CareerReach AI · Your next chapter, thoughtfully built.
        </p>
      </section>
    </main>
  );
}
