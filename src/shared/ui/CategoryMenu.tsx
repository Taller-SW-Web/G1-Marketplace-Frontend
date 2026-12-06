"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { AccountMenu } from "@/features/auth/AccountMenu";
import { isHome } from "@/features/catalog/api";
import type { HomeDTO, QueryState } from "@/features/catalog/types";
import { useCatalog } from "@/features/catalog/useCatalog";

function CategoryLinks({ state, retry, onNavigate }: {
  state: QueryState<HomeDTO>;
  retry: () => void;
  onNavigate?: () => void;
}) {
  if (state.status === "loading") {
    return <p className="category-menu-status" role="status">Cargando categorías…</p>;
  }
  if (state.status === "error") {
    return (
      <div className="category-menu-error">
        <p role="alert">No pudimos cargar las categorías.</p>
        <button type="button" onClick={retry}>Reintentar</button>
      </div>
    );
  }
  if (state.data.categories.length === 0) {
    return <p className="category-menu-status">No hay categorías activas.</p>;
  }
  return (
    <ul className="category-menu-list">
      {state.data.categories.map((category) => (
        <li key={category.categoryId}>
          <Link
            href={`/catalogo?categoryIds=${encodeURIComponent(category.categoryId)}`}
            onClick={onNavigate}
          >
            {category.name}
            <img src="/figma/catalog-filter-arrow-20.svg" alt="" width="20" height="20" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function CategoryMenu() {
  const { state, retry } = useCatalog("home", isHome);
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuId = useId();
  const desktopTrigger = useRef<HTMLButtonElement>(null);
  const desktopPanel = useRef<HTMLElement>(null);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const mobileDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!desktopOpen) return;
    desktopPanel.current?.querySelector<HTMLElement>("a, button")?.focus();
  }, [desktopOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const dialog = mobileDialog.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
  }, [mobileOpen]);

  function closeDesktopMenu() {
    setDesktopOpen(false);
    window.requestAnimationFrame(() => desktopTrigger.current?.focus());
  }

  function closeMobileMenu() {
    if (mobileDialog.current?.open) mobileDialog.current.close();
    setMobileOpen(false);
    window.requestAnimationFrame(() => mobileTrigger.current?.focus());
  }

  function handleDesktopKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setDesktopOpen(true);
    }
    if (event.key === "Escape" && desktopOpen) {
      event.preventDefault();
      closeDesktopMenu();
    }
  }

  return (
    <div className="category-menu-shell">
      <button
        ref={mobileTrigger}
        className="mobile-category-trigger"
        type="button"
        aria-label="Abrir menú de categorías"
        aria-haspopup="dialog"
        aria-expanded={mobileOpen}
        aria-controls={`${menuId}-mobile`}
        onClick={() => setMobileOpen(true)}
      >
        <img src="/figma/favorite-menu-22.svg" alt="" width="22" height="22" />
      </button>

      <nav className="category-navigation category-navigation--header" aria-label="Categorías">
        <Link href="/catalogo">Todo el catálogo</Link>
        {state.status === "ready" && state.data.categories.map((category) => (
          <Link
            key={category.categoryId}
            href={`/catalogo?categoryIds=${encodeURIComponent(category.categoryId)}`}
          >
            {category.name}
          </Link>
        ))}
      </nav>

      <button
        ref={desktopTrigger}
        className="desktop-category-trigger"
        type="button"
        aria-expanded={desktopOpen}
        aria-controls={desktopOpen ? `${menuId}-desktop` : undefined}
        onClick={() => setDesktopOpen((open) => !open)}
        onKeyDown={handleDesktopKeyDown}
      >
        Explorar categorías <span aria-hidden="true">⌄</span>
      </button>

      {desktopOpen && (
        <section
          ref={desktopPanel}
          id={`${menuId}-desktop`}
          className="desktop-category-panel"
          aria-labelledby={`${menuId}-desktop-title`}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              closeDesktopMenu();
            }
          }}
        >
          <div>
            <h2 id={`${menuId}-desktop-title`}>Explorar categorías</h2>
            <CategoryLinks state={state} retry={retry} onNavigate={() => setDesktopOpen(false)} />
          </div>
          <div className="category-menu-account">
            <AccountMenu />
            <Link href="/favoritos" onClick={closeDesktopMenu}>Favoritos</Link>
          </div>
        </section>
      )}

      <dialog
        ref={mobileDialog}
        id={`${menuId}-mobile`}
        className="mobile-category-dialog"
        aria-labelledby={`${menuId}-mobile-title`}
        onCancel={(event) => {
          event.preventDefault();
          closeMobileMenu();
        }}
        onClose={() => {
          setMobileOpen(false);
          window.requestAnimationFrame(() => mobileTrigger.current?.focus());
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMobileMenu();
        }}
      >
        <div className="mobile-category-dialog-content">
          <div className="mobile-category-heading">
            <h2 id={`${menuId}-mobile-title`}>Explorar categorías</h2>
            <button
              className="mobile-category-close"
              type="button"
              aria-label="Cerrar menú"
              onClick={closeMobileMenu}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <Link className="category-menu-all" href="/catalogo" onClick={closeMobileMenu}>
            Todo el catálogo <img src="/figma/catalog-filter-arrow-20.svg" alt="" width="20" height="20" />
          </Link>
          <nav aria-label="Categorías">
            <CategoryLinks state={state} retry={retry} onNavigate={closeMobileMenu} />
          </nav>
          <div className="category-menu-account">
            <AccountMenu />
            <Link href="/favoritos" onClick={closeMobileMenu}>Favoritos</Link>
          </div>
        </div>
      </dialog>
    </div>
  );
}
