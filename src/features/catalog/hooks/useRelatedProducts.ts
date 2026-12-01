"use client";
import { useEffect, useState } from "react";
import { fetchRelatedProducts } from "../services/product-recommendations.service";
import type { RelatedProductsState } from "../types/product-recommendations.types";

/**
 * Orquesta F-015 sin bloquear la ficha y conserva separados el resultado vacío
 * y los errores técnicos para que el consumidor pueda distinguirlos.
 */
export function useRelatedProducts(slug: string) {
  const [attempt, setAttempt] = useState(0);
  const key = `${slug}:${attempt}`;
  const [result, setResult] = useState<{
    key: string;
    state: RelatedProductsState;
  }>({ key, state: { kind: "loading" } });

  useEffect(() => {
    if (!slug) return;

    const controller = new AbortController();
    fetchRelatedProducts(slug, controller.signal).then((state) => {
      if (controller.signal.aborted) return;
      setResult({ key, state });
    });

    return () => controller.abort();
  }, [slug, key]);

  const state: RelatedProductsState =
    result.key === key ? result.state : { kind: "loading" };

  return { state, retry: () => setAttempt((value) => value + 1) };
}
