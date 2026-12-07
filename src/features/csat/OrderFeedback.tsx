"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { PostDeliveryFeedback, type FeedbackDraft, type FeedbackResult } from "./PostDeliveryFeedback";
import { deliveryReasons } from "./reasons";

const ineligibleCodes = ["ORDER_FORBIDDEN", "ORDER_NOT_AVAILABLE", "PROMPT_NOT_ELIGIBLE", "ORDER_NOT_DELIVERED"];

export function OrderFeedback({ orderId, onDismiss }: { orderId: string; onDismiss?: () => void }) {
  const { session } = useAuth();
  const identity = session.authenticated ? session.user?.id : undefined;
  if (!identity) return null;
  return <EligibleOrderFeedback key={`${identity}:${orderId}`} orderId={orderId} identity={identity} onDismiss={onDismiss} />;
}

function EligibleOrderFeedback({ orderId, identity, onDismiss }: {
  orderId: string;
  identity: string;
  onDismiss?: () => void;
}) {
  const endpoint = `/api/orders/${encodeURIComponent(orderId)}/csat`;
  const [eligible, setEligible] = useState(false);
  const [acknowledgement, setAcknowledgement] = useState<"pending" | "failed" | "ready">("pending");
  const [attempt, setAttempt] = useState(0);
  const evaluateButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function checkEligibility() {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted && data?.eligible === true) setEligible(true);
      } catch {
        // Keep the invitation hidden when eligibility cannot be confirmed.
      }
    }
    void checkEligibility();
    return () => controller.abort();
  }, [endpoint]);

  useEffect(() => {
    const element = evaluateButton.current;
    if (!eligible || !element) return;
    const controller = new AbortController();
    async function acknowledge() {
      try {
        const response = await fetch(`${endpoint}/shown`, { method: "POST", signal: controller.signal });
        if (!controller.signal.aborted) setAcknowledgement(response.status === 204 ? "ready" : "failed");
      } catch {
        if (!controller.signal.aborted) setAcknowledgement("failed");
      }
    }
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer?.disconnect();
      if (!controller.signal.aborted) void acknowledge();
    });
    if (observer) observer.observe(element);
    else void acknowledge();
    return () => {
      observer?.disconnect();
      controller.abort();
    };
  }, [eligible, endpoint, attempt]);

  async function submit(draft: FeedbackDraft, signal: AbortSignal): Promise<FeedbackResult> {
    if (acknowledgement !== "ready") throw new Error("Feedback acknowledgement pending");
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft), signal,
      });
    } catch {
      return "uncertain";
    }
    if (response.status === 201) return "submitted";
    const payload = await response.json().catch(() => null);
    if (response.status === 409 && payload?.code === "CSAT_ALREADY_SUBMITTED") return "duplicate";
    if (response.status === 502 && payload?.code === "RESULT_UNCERTAIN") return "uncertain";
    if ([403, 404, 409, 422].includes(response.status) && ineligibleCodes.includes(payload?.code)) return "ineligible";
    throw new Error("Feedback not confirmed");
  }

  if (!eligible) return null;
  return <div className="order-feedback">
    <PostDeliveryFeedback orderId={orderId} identity={identity} eligible catalog={deliveryReasons}
      actionLabel="Evaluar" actionRef={evaluateButton} compact={Boolean(onDismiss)}
      dismissible={Boolean(onDismiss)} onDismiss={onDismiss} submit={submit}
      acknowledgement={{ status: acknowledgement, retry: () => {
        setAcknowledgement("pending");
        setAttempt(value => value + 1);
      } }} />
  </div>;
}
