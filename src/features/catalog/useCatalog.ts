"use client";
import { useEffect, useState } from "react";
import { CatalogRequestError, readCatalog } from "./api";
import type { CatalogSource, QueryState } from "./types";
import { readHomeShared } from "./readHomeShared";
import type { InitialCatalogData } from "@/shared/server/initial-catalog";

export function useCatalog<T>(
  path: string | null,
  validate: (value: unknown) => value is T,
  initial?: InitialCatalogData<T>,
) {
  const [result, setResult] = useState<{ key: string; state: QueryState<T> }>({
    key: initial && initial.path === path ? `${path}:0` : path ?? "",
    state: initial && initial.path === path
      ? { status: "ready", data: initial.data, source: initial.source as CatalogSource }
      : { status: "loading" },
  });
  const [attempt, setAttempt] = useState(0);
  const key = `${path}:${attempt}`;
  useEffect(() => {
    if (path === null) return;
    if (initial?.path === path && result.key === key && result.state.status === "ready") return;
    const controller = new AbortController();
    (path === "home" ? readHomeShared(validate, controller.signal) : readCatalog(path, validate, controller.signal))
      .then((result) => {
        if (!controller.signal.aborted)
          setResult({ key, state: { status: "ready", ...result } });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setResult({
          key,
          state: {
            status: "error",
            code:
              error instanceof CatalogRequestError
                ? error.code
                : "CATALOG_UNAVAILABLE",
            message:
              error instanceof CatalogRequestError
                ? error.message
                : "No pudimos cargar el catálogo. Inténtalo nuevamente.",
          },
        });
      });
    return () => controller.abort();
  }, [path, key, validate, initial, result.key, result.state.status]);
  return {
    state:
      path !== null && result.key === key
        ? result.state
        : ({ status: "loading" } as QueryState<T>),
    retry: () => setAttempt((value) => value + 1),
  };
}
