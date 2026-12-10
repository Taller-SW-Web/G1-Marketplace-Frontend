"use client";

import { useCallback, useEffect, useState } from "react";
import { orderStateTone } from "@/features/orders/OrderProgress";
import { PostDeliveryFeedback, type ReasonCatalog } from "./PostDeliveryFeedback";
import { markOrderCsatShown, readOrderCsatEligibility, submitOrderFeedback } from "./connected-transport";

const EMPTY_CATALOG: ReasonCatalog = { GOOD: [], REGULAR: [], BAD: [] };

type ShownState =
  | { orderId: string; status: "pending" | "confirmed" }
  | { orderId: string; status: "error"; message: string };

export function OrderDeliveryFeedback({ orderId, orderState }: { orderId: string; orderState: string }) {
  const isDelivered = orderStateTone(orderState) === "delivered" || orderState === "DELIVERED";
  const [eligibleOrderId, setEligibleOrderId] = useState<string | null>(null);
  const [shownState, setShownState] = useState<ShownState | null>(null);

  const acknowledgeShown = useCallback(
    (signal?: AbortSignal) => {
      void markOrderCsatShown(orderId, signal)
        .then(() => {
          if (!signal?.aborted) setShownState({ orderId, status: "confirmed" });
        })
        .catch(() => {
          if (!signal?.aborted) {
            setShownState({
              orderId,
              status: "error",
              message: "No pudimos confirmar la disponibilidad de la evaluación. Inténtalo nuevamente.",
            });
          }
        });
    },
    [orderId],
  );

  useEffect(() => {
    if (!isDelivered) return;
    const controller = new AbortController();
    void readOrderCsatEligibility(orderId, controller.signal)
      .then((isEligible) => {
        if (controller.signal.aborted) return;
        if (!isEligible) {
          setEligibleOrderId(null);
          return;
        }
        setEligibleOrderId(orderId);
        setShownState({ orderId, status: "pending" });
        acknowledgeShown(controller.signal);
      })
      .catch(() => {
        if (!controller.signal.aborted) setEligibleOrderId(null);
      });
    return () => controller.abort();
  }, [acknowledgeShown, isDelivered, orderId]);

  const handleRetryShown = useCallback(() => {
    setShownState({ orderId, status: "pending" });
    acknowledgeShown();
  }, [acknowledgeShown, orderId]);

  const eligible = isDelivered && eligibleOrderId === orderId;
  if (!eligible) return null;

  const currentShown = shownState?.orderId === orderId ? shownState : null;
  const shownConfirmed = currentShown?.status === "confirmed";
  const shownError = currentShown?.status === "error" ? currentShown.message : undefined;

  return (
    <PostDeliveryFeedback
      orderId={orderId}
      identity={orderId}
      eligible={eligible}
      catalog={EMPTY_CATALOG}
      shownConfirmed={shownConfirmed}
      shownError={shownError}
      onRetryShown={handleRetryShown}
      submit={(draft, signal) => submitOrderFeedback(orderId, draft, signal)}
    />
  );
}
