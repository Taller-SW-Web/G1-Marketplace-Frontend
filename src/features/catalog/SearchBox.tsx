"use client";
import { FormEvent, useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { TextField } from "@/shared/ui/TextField";
import { isCatalogPage, readCatalog } from "./api";
import type { ProductCardDTO } from "./types";

type SuggestionState = {
  query: string;
  status: "loading" | "ready" | "error";
  items: ProductCardDTO[];
};

export function SearchBox({ compact = false }: { compact?: boolean }) {
  const params = useSearchParams();
  const applied = params.get("q") || "";
  return <SearchForm key={applied} applied={applied} compact={compact} />;
}

function SearchForm({ applied, compact }: { applied: string; compact: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const [value, setValue] = useState(applied);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const [focused, setFocused] = useState(false);
  const [dismissedQuery, setDismissedQuery] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [suggestions, setSuggestions] = useState<SuggestionState | null>(null);
  const listboxId = useId();
  const root = useRef<HTMLDivElement>(null);
  const normalized = value.trim().replace(/\s+/gu, " ");
  const queryLength = Array.from(normalized).length;
  const validSuggestionQuery = queryLength >= 2 && queryLength <= 120;

  useEffect(() => {
    if (!focused || !validSuggestionQuery || dismissedQuery === normalized) {
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      setSuggestions({ query: normalized, status: "loading", items: [] });
      readCatalog(
        `products?q=${encodeURIComponent(normalized)}&page=0&pageSize=6`,
        isCatalogPage,
        controller.signal,
      )
        .then(({ data }) => {
          if (!controller.signal.aborted) {
            setSuggestions({
              query: normalized,
              status: "ready",
              items: data.data.slice(0, 6),
            });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setSuggestions({ query: normalized, status: "error", items: [] });
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [dismissedQuery, focused, normalized, validSuggestionQuery]);

  const currentSuggestions = suggestions?.query === normalized ? suggestions : null;
  const suggestionsOpen = Boolean(
    focused && validSuggestionQuery && dismissedQuery !== normalized &&
    currentSuggestions && currentSuggestions.status !== "error",
  );
  const listboxOpen = Boolean(
    suggestionsOpen && currentSuggestions?.status === "ready" && currentSuggestions.items.length,
  );

  function selectSuggestion(product: ProductCardDTO) {
    setFocused(false);
    setSuggestions(null);
    setActiveIndex(-1);
    router.push(`/productos/${encodeURIComponent(product.slug)}`);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(isPending) return;
    if(
      normalized &&
      (queryLength < 2 || queryLength > 120)
    ) {
      setError("Escribe entre 2 y 120 caracteres.");
      return;
    }
    const next = compact ? new URLSearchParams() : new URLSearchParams(params.toString());
    if(normalized) next.set("q", normalized);
    else next.delete("q");
    next.delete("page");
    setError("");
    setValue(normalized);
    startTransition(() =>
      router.push(`/catalogo${next.size ? `?${next}` : ""}`),
    );
  }
  return (
    <div
      ref={root}
      className="search-box"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocused(false);
          setActiveIndex(-1);
        }
      }}
    >
      <form
        className="search-form"
        role="search"
        aria-label="Búsqueda de productos"
        onSubmit={submit}
      >
        <TextField
          label="Buscar productos"
          labelHidden
          name="q"
          type="search"
          autoComplete="off"
          value={value}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={listboxOpen}
          aria-controls={listboxOpen ? listboxId : undefined}
          aria-activedescendant={
            listboxOpen && activeIndex >= 0
              ? `${listboxId}-option-${activeIndex}`
              : undefined
          }
          onFocus={() => setFocused(true)}
          onChange={(event) => {
            setValue(event.target.value);
            setError("");
            setDismissedQuery(null);
            setActiveIndex(-1);
            setSuggestions(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && suggestionsOpen) {
              event.preventDefault();
              setDismissedQuery(normalized);
              setSuggestions(null);
              setActiveIndex(-1);
            } else if (event.key === "ArrowDown" && suggestionsOpen && currentSuggestions?.status === "ready" && currentSuggestions.items.length) {
              event.preventDefault();
              setActiveIndex((index) => (index + 1) % currentSuggestions.items.length);
            } else if (event.key === "ArrowUp" && suggestionsOpen && currentSuggestions?.status === "ready" && currentSuggestions.items.length) {
              event.preventDefault();
              setActiveIndex((index) => index <= 0 ? currentSuggestions.items.length - 1 : index - 1);
            } else if (event.key === "Enter" && activeIndex >= 0 && currentSuggestions?.status === "ready") {
              event.preventDefault();
              const active = currentSuggestions.items[activeIndex];
              if (active) selectSuggestion(active);
            }
          }}
          placeholder="Busca productos o marcas"
          error={error}
          controlClassName="search-control"
          endAdornment={
            <button type="submit" className="search-submit" aria-label="Buscar">
              <img src="/figma/search-20.svg" alt="" width="20" height="20" />
            </button>
          }
        />
      </form>
      {suggestionsOpen && currentSuggestions && (
        <div className="search-suggestions">
          <p className="search-suggestions-title">Sugerencias</p>
          {currentSuggestions.status === "loading" ? (
            <p className="search-suggestions-status" role="status">Buscando sugerencias…</p>
          ) : currentSuggestions.items.length === 0 ? (
            <p className="search-suggestions-status" role="status">No encontramos sugerencias.</p>
          ) : (
            <ul id={listboxId} role="listbox" aria-label="Sugerencias de productos">
              {currentSuggestions.items.map((product, index) => (
                <li
                  key={product.productId}
                  id={`${listboxId}-option-${index}`}
                  role="option"
                  aria-selected={activeIndex === index}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectSuggestion(product)}
                >
                  <span>{product.name}</span>
                  <img src="/figma/catalog-sort-arrow-16.svg" alt="" width="20" height="20" />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
