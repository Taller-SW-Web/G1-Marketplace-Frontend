"use client";

import { useCallback, type RefCallback } from "react";

/** Anima el elemento al entrar en pantalla, si el navegador soporta IntersectionObserver. */
export function useReveal<T extends HTMLElement>(): RefCallback<T> {
  return useCallback((node) => {
    if (!node || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    let observer: IntersectionObserver | null = null;
    try {
      observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            observer?.unobserve(entry.target);
          }
        }
      }, { rootMargin: "0px 0px -10% 0px", threshold: 0.12 });
      observer.observe(node);
    } catch {
      observer?.disconnect();
      return;
    }

    return () => observer?.disconnect();
  }, []);
}
