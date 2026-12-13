"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { AccountMenu } from "@/features/auth/AccountMenu";
import { SearchBox } from "@/features/catalog/SearchBox";
import { CategoryNavigation } from "@/features/catalog/CategoryNavigation";
import { ShellCounters } from "./ShellCounters";
import { PromotionBar } from "./PromotionBar";
import "./marketplace-shell.css";

export function Header() {
  const pathname = usePathname();

  const reduced = pathname === "/checkout" || pathname.startsWith("/checkout/");
  return <MarketplaceHeader key={pathname} reduced={reduced} />;
}

function MarketplaceHeader({ reduced }: { reduced: boolean }) {
  const drawer = useRef<HTMLDialogElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const searchRegion = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hidden, setHidden] = useState(false);

  // El encabezado se oculta al bajar por los productos y reaparece al subir.
  // Nunca se oculta con el menú abierto ni con el foco dentro.
  useEffect(() => {
    let lastY = window.scrollY;
    let pending = false;
    const update = () => {
      pending = false;
      const y = window.scrollY;
      const delta = y - lastY;
      lastY = y;
      const locked = Boolean(drawer.current?.open) ||
        Boolean(headerRef.current?.contains(document.activeElement));
      if (y <= 80 || delta < -6) setHidden(false);
      else if (delta > 6 && !locked) setHidden(true);
    };
    const onScroll = () => {
      if (pending) return;
      pending = true;
      window.requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const tablet = window.matchMedia("(min-width: 768px)");
    const closeOnTablet = () => {
      if (tablet.matches) drawer.current?.close();
    };
    tablet.addEventListener("change", closeOnTablet);
    return () => tablet.removeEventListener("change", closeOnTablet);
  }, []);

  return (
    <>
      <a className="skip-link marketplace-skip" href="#contenido">Saltar al contenido</a>
      <header ref={headerRef} className="site-header marketplace-header" data-reduced={reduced} data-hidden={hidden}
        onFocusCapture={() => setHidden(false)}>
        {!reduced && <PromotionBar message="Descubre las ofertas del catálogo" />}
        <div className="marketplace-container marketplace-header-row">
          <button ref={menuTrigger} className="marketplace-icon-button marketplace-mobile-only" type="button"
            aria-label="Abrir menú" aria-haspopup="dialog" aria-controls="marketplace-drawer" aria-expanded={drawerOpen}
            onClick={() => {
              drawer.current?.showModal();
              setDrawerOpen(true);
            }}>
            <img src="/figma/favorite-menu-22.svg" alt="" width="22" height="22" />
          </button>
          <Link href="/" className="brand marketplace-brand" aria-label="Inka Athletics, inicio">
            <img src="/figma/logo-optimized.webp" alt="" width="150" height="61" />
          </Link>
          {!reduced && <DesktopCategoryMenu />}
          {!reduced && <div id="marketplace-search" ref={searchRegion} className="marketplace-search">
            <Suspense fallback={<div className="search-placeholder" />}>
              <SearchBox />
            </Suspense>
          </div>}
          <div className="marketplace-actions">
            <div className="marketplace-desktop-account"><AccountMenu /></div>
            {!reduced && <>
            <ShellCounters />
            </>}
          </div>
        </div>
        <dialog ref={drawer} id="marketplace-drawer" className="marketplace-drawer" aria-labelledby="marketplace-drawer-title"
          onClose={() => {
            setDrawerOpen(false);
            if (menuTrigger.current?.getClientRects().length) menuTrigger.current.focus();
            else if (searchRegion.current) searchRegion.current.querySelector("input")?.focus();
            else document.querySelector<HTMLElement>(".marketplace-desktop-account :is(summary, a)")?.focus();
          }}
          onClick={event => { if (event.target === event.currentTarget) drawer.current?.close(); }}>
          <div className="marketplace-drawer-content">
            <div className="marketplace-drawer-heading">
              <h2 id="marketplace-drawer-title">Menú</h2>
              <button className="marketplace-icon-button" type="button" aria-label="Cerrar menú"
                onClick={() => drawer.current?.close()}>
                <img src="/figma/auth/close.svg" alt="" width="20" height="20" />
              </button>
            </div>
            {drawerOpen && <>
              <div className="marketplace-drawer-account"><AccountMenu onNavigate={() => drawer.current?.close()} /></div>
              {!reduced && <CategoryNavigation onNavigate={() => drawer.current?.close()} />}
            </>}
          </div>
        </dialog>
      </header>
    </>
  );
}

function DesktopCategoryMenu() {
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  function closeMenu() {
    if (menu.current) menu.current.open = false;
  }

  return (
    <details ref={menu} className="marketplace-desktop-nav"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) closeMenu();
      }}
      onKeyDown={event => {
        const details = event.currentTarget;
        if (event.key === "Escape" && details.open) {
          event.preventDefault();
          closeMenu();
          trigger.current?.focus();
          return;
        }
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        details.open = true;
        const links = Array.from(details.querySelectorAll<HTMLAnchorElement>("nav a"));
        const index = links.findIndex(link => link === event.target);
        const next = event.key === "ArrowDown"
          ? links[index + 1] ?? links[0]
          : links[index - 1] ?? links.at(-1);
        next?.focus();
      }}>
      <summary ref={trigger} className="marketplace-category-trigger">
        Categorías
        <img src="/figma/favorite-chevron-12.svg" alt="" width="12" height="12" />
      </summary>
      <CategoryNavigation onNavigate={() => {
        trigger.current?.focus();
        closeMenu();
      }} />
    </details>
  );
}
