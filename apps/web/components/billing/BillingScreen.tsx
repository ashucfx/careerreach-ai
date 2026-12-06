"use client";

import { useCallback, useEffect, useState } from "react";

import { AppIcon, Badge, Button, Card, Modal, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import type {
  BillingCheckoutSession,
  BillingPlan,
  BillingPlanKey,
  BillingStatus,
} from "@/lib/types";

type CheckoutResult = {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
};

interface RazorpayOptions {
  key: string;
  subscription_id: string;
  name: string;
  description: string;
  prefill: { email: string };
  theme: { color: string };
  handler: (result: CheckoutResult) => void;
  modal: { ondismiss: () => void };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: "payment.failed", handler: (response: { error?: { description?: string } }) => void) => void;
}

interface RazorpayConstructor {
  new (options: RazorpayOptions): RazorpayInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

interface BillingScreenProps {
  token: string;
  email: string;
  onNotice: (message: string) => void;
}

const checkoutScriptUrl = "https://checkout.razorpay.com/v1/checkout.js";

function loadCheckoutScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = checkoutScriptUrl;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Secure checkout could not be loaded."));
    document.body.appendChild(script);
  });
}

function formatPrice(amountPaise: number, currency: string): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amountPaise / 100);
}

function formatDate(value: string | null): string {
  if (!value) return "Pending";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
}

function planLabel(planKey: BillingPlanKey): string {
  if (planKey === "pro_monthly") return "CareerReach Pro · Monthly";
  if (planKey === "pro_annual") return "CareerReach Pro · Annual";
  return "Free";
}

function statusTone(status: BillingStatus["subscription"]["status"]) {
  if (status === "active") return "success" as const;
  if (status === "created" || status === "authenticated" || status === "pending") {
    return "warning" as const;
  }
  if (status === "failed" || status === "halted" || status === "expired") {
    return "error" as const;
  }
  return "neutral" as const;
}

function statusLabel(status: BillingStatus["subscription"]["status"]): string {
  const labels: Record<BillingStatus["subscription"]["status"], string> = {
    free: "Free",
    creating: "Setting up",
    created: "Checkout started",
    authenticated: "Activation pending",
    active: "Active",
    pending: "Payment retry",
    halted: "Payment needed",
    paused: "Paused",
    cancelled: "Cancelled",
    completed: "Ended",
    expired: "Expired",
    failed: "Setup failed",
  };
  return labels[status];
}

function planPeriod(plan: BillingPlan): string {
  if (plan.interval === "month") return "per month";
  if (plan.interval === "year") return "per year";
  return "always";
}

export function BillingScreen({ token, email, onNotice }: BillingScreenProps) {
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [checkoutPlan, setCheckoutPlan] = useState<Exclude<BillingPlanKey, "free"> | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setBilling(await apiRequest<BillingStatus>("/billing", token));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not load your billing information.",
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    void apiRequest<BillingStatus>("/billing", token).then(
      (result) => {
        if (!active) return;
        setBilling(result);
        setLoading(false);
      },
      (requestError: unknown) => {
        if (!active) return;
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Could not load your billing information.",
        );
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [token]);

  async function startCheckout(planKey: Exclude<BillingPlanKey, "free">) {
    setCheckoutPlan(planKey);
    setError("");
    try {
      const session = await apiRequest<BillingCheckoutSession>(
        "/billing/subscriptions",
        token,
        {
          method: "POST",
          body: JSON.stringify({ plan_key: planKey }),
        },
      );
      await loadCheckoutScript();
      if (!window.Razorpay) {
        throw new Error("Secure checkout could not be initialized.");
      }

      const checkout = new window.Razorpay({
        key: session.key_id,
        subscription_id: session.provider_subscription_id,
        name: "CareerReach",
        description: session.plan_name,
        prefill: { email: session.email || email },
        theme: { color: "#1D5EFF" },
        handler: (result) => {
          void (async () => {
            try {
              if (result.razorpay_subscription_id !== session.provider_subscription_id) {
                throw new Error("The subscription could not be verified.");
              }
              await apiRequest<void>("/billing/verify", token, {
                method: "POST",
                body: JSON.stringify({
                  provider_subscription_id: session.provider_subscription_id,
                  payment_id: result.razorpay_payment_id,
                  signature: result.razorpay_signature,
                }),
              });
              await refresh();
              onNotice(
                "Payment authorization received. Your plan will update when the payment provider confirms activation.",
              );
            } catch (verificationError) {
              setError(
                verificationError instanceof Error
                  ? verificationError.message
                  : "Payment verification failed.",
              );
            } finally {
              setCheckoutPlan(null);
            }
          })();
        },
        modal: {
          ondismiss: () => setCheckoutPlan(null),
        },
      });
      checkout.on("payment.failed", (response) => {
        setError(response.error?.description ?? "Payment was not completed.");
        setCheckoutPlan(null);
      });
      checkout.open();
    } catch (checkoutError) {
      setError(
        checkoutError instanceof Error
          ? checkoutError.message
          : "Could not start secure checkout.",
      );
      setCheckoutPlan(null);
    }
  }

  async function cancelSubscription() {
    setCancelling(true);
    setError("");
    try {
      await apiRequest<void>("/billing/cancel", token, { method: "POST" });
      setConfirmCancel(false);
      await refresh();
      onNotice("Your subscription is set to end with the current billing period.");
    } catch (cancelError) {
      setError(
        cancelError instanceof Error
          ? cancelError.message
          : "Could not cancel the subscription.",
      );
    } finally {
      setCancelling(false);
    }
  }

  const subscription = billing?.subscription;
  const canCancel =
    subscription &&
    ["active", "pending", "halted"].includes(subscription.status) &&
    !subscription.cancel_at_period_end;
  const checkoutPending =
    subscription &&
    ["creating", "created", "authenticated"].includes(subscription.status);

  return (
    <>
      <PageHeader
        eyebrow="Your account"
        title="Plan & billing"
        subtitle="Manage your CareerReach plan and see how much of your monthly research and outreach allowance you’ve used."
      />

      {error && (
        <div className="billing-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <Card className="billing-loading" aria-label="Loading billing information">
          <span className="spinner" aria-hidden="true" />
          <span>Loading your plan…</span>
        </Card>
      ) : billing ? (
        <>
          <Card className="billing-current" interactive>
            <div className="billing-current-copy">
              <span className="billing-kicker">CURRENT PLAN</span>
              <h2>
                {subscription?.paid_access
                  ? planLabel(subscription.plan_key)
                  : checkoutPending
                    ? `Selected: ${planLabel(subscription.plan_key)}`
                    : "Free"}
              </h2>
              <p>
                {subscription?.status === "active"
                  ? subscription.cancel_at_period_end
                    ? `Your plan remains active until ${formatDate(subscription.current_period_end)}.`
                    : `Next billing date: ${formatDate(subscription.current_period_end)}.`
                  : subscription?.status === "authenticated"
                    ? "Payment authorization received. Your plan is waiting for provider confirmation."
                    : subscription?.status === "created"
                      ? "Checkout was started but payment has not been authorized."
                      : subscription?.paid_access
                        ? "Your plan remains available while the payment provider retries the current billing cycle."
                      : "You can use the free plan and upgrade whenever you need more capacity."}
              </p>
            </div>
            <div className="billing-current-status">
              <Badge tone={statusTone(subscription?.status ?? "free")}>
                {statusLabel(subscription?.status ?? "free")}
              </Badge>
              {canCancel && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmCancel(true)}
                >
                  Cancel subscription
                </Button>
              )}
            </div>
          </Card>

          <section className="billing-usage-section" aria-labelledby="usage-heading">
            <div className="billing-section-heading">
              <div>
                <span className="billing-kicker">MONTHLY USAGE</span>
                <h2 id="usage-heading">Your allowance</h2>
              </div>
              <span>Resets {formatDate(billing.usage[0]?.resets_at ?? null)}</span>
            </div>
            <div className="billing-usage-grid">
              {billing.usage.map((item) => {
                const percent = Math.min(100, Math.round((item.used / item.limit) * 100));
                return (
                  <Card className="billing-usage-card" key={item.feature}>
                    <div className="billing-usage-top">
                      <span className="billing-usage-icon">
                        <AppIcon
                          name={item.feature === "discoveries" ? "jobs" : "campaign"}
                          size={20}
                        />
                      </span>
                      <span>{item.label}</span>
                    </div>
                    <strong>
                      {item.used} <small>of {item.limit}</small>
                    </strong>
                    <div
                      className="billing-progress-track"
                      role="progressbar"
                      aria-label={item.label}
                      aria-valuemin={0}
                      aria-valuemax={item.limit}
                      aria-valuenow={item.used}
                    >
                      <span style={{ width: `${percent}%` }} />
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>

          <section className="billing-plans-section" aria-labelledby="plans-heading">
            <div className="billing-section-heading">
              <div>
                <span className="billing-kicker">CHOOSE YOUR PLAN</span>
                <h2 id="plans-heading">More room to reach the right people</h2>
              </div>
              <span>Secure recurring payments</span>
            </div>
            <div className="billing-plan-grid">
              {billing.plans.map((plan) => (
                <Card
                  className={`billing-plan-card ${plan.key === "pro_monthly" ? "billing-plan-featured" : ""}`}
                  key={plan.key}
                  interactive
                >
                  <div className="billing-plan-top">
                    <span className="billing-plan-icon">
                      <AppIcon name={plan.key === "free" ? "profile" : "billing"} size={21} />
                    </span>
                    {plan.key === subscription?.plan_key &&
                      subscription?.status !== "free" && (
                      <Badge tone="info">
                        {subscription?.paid_access ? "Current" : "Selected"}
                      </Badge>
                    )}
                  </div>
                  <h3>{plan.name}</h3>
                  <p className="billing-plan-price">
                    <strong>{formatPrice(plan.amount_paise, plan.currency)}</strong>
                    <span> / {planPeriod(plan)}</span>
                  </p>
                  <ul>
                    {plan.features.map((feature) => (
                      <li key={feature}>
                        <span aria-hidden="true">✓</span>
                        {feature}
                      </li>
                    ))}
                  </ul>
                  {plan.key === "free" ? (
                    <Button type="button" variant="secondary" disabled>
                      Included
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant={plan.key === "pro_monthly" ? "primary" : "secondary"}
                      disabled={
                        !plan.available ||
                        Boolean(subscription?.paid_access) ||
                        Boolean(checkoutPending && plan.key !== subscription?.plan_key) ||
                        subscription?.status === "authenticated" ||
                        subscription?.status === "creating" ||
                        checkoutPlan !== null
                      }
                      loading={checkoutPlan === plan.key}
                      onClick={() => {
                        if (plan.key !== "free") void startCheckout(plan.key);
                      }}
                    >
                      {plan.available
                        ? subscription?.status === "created" &&
                          plan.key === subscription.plan_key
                          ? "Continue checkout"
                          : subscription?.status === "authenticated"
                            ? "Activation pending"
                            : "Choose this plan"
                        : "Online checkout unavailable"}
                    </Button>
                  )}
                </Card>
              ))}
            </div>
            {!billing.plans.some((plan) => plan.key !== "free" && plan.available) && (
              <p className="billing-availability" role="status">
                Secure online checkout is not available right now. You can continue using your current plan.
              </p>
            )}
          </section>
          <p className="billing-footnote">
            Payments are processed by Razorpay. CareerReach does not store your card or bank details.
          </p>
        </>
      ) : null}

      <Modal
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        eyebrow="Subscription"
        title="Cancel at the end of this billing period?"
      >
        <p className="muted">
          Your Pro allowance stays available through {formatDate(subscription?.current_period_end ?? null)}.
          No further renewal will be scheduled after that date.
        </p>
        <div className="modal-actions">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setConfirmCancel(false)}
          >
            Keep subscription
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={cancelling}
            onClick={() => void cancelSubscription()}
          >
            Confirm cancellation
          </Button>
        </div>
      </Modal>
    </>
  );
}
