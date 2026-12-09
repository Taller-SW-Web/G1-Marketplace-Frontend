"use client";

import { useCallback, useEffect, useState } from "react";
import { orderStateTone } from "@/features/orders/OrderProgress";
import { PostDeliveryFeedback, type ReasonCatalog } from "./PostDeliveryFeedback";
import { markOrderCsatShown, readOrderCsatEligibility, submitOrderFeedback } from "./connected-transport";

const EMPTY_CATALOG: ReasonCatalog = { GOOD: [], REGULAR: [], BAD: [] };

export function OrderDeliveryFeedback({ orderId, orderState }: { orderId: string; orderState: string }) {
  const isDelivered = orderStateTone(orderState) === "delivered" || orderState === "DELIVERED";
  const [eligibleOrderId, setEligibleOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!isDelivered) return;
    const controller = new AbortController();
    void readOrderCsatEligibility(orderId, controller.signal)
      .then((isEligible) => {
        if (!controller.signal.aborted) {
          setEligibleOrderId(isEligible ? orderId : null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setEligibleOrderId(null);
      });
    return () => controller.abort();
  }, [isDelivered, orderId]);

  const handleShown = useCallback(() => {
    void markOrderCsatShown(orderId);
  }, [orderId]);

  const eligible = isDelivered && eligibleOrderId === orderId;
  if (!eligible) return null;

  return (
    <PostDeliveryFeedback
      orderId={orderId}
      identity={orderId}
      eligible={eligible}
      catalog={EMPTY_CATALOG}
      onShown={handleShown}
      submit={(draft, signal) => submitOrderFeedback(orderId, draft, signal)}
    />
  );
}
