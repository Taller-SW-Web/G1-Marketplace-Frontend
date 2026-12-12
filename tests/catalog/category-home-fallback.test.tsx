import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { CategoryStrip } from "@/features/home/HomeSections";
import type { CategoryTile } from "@/features/home/selection";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: {
    href: string;
    children: ReactNode;
  } & Record<string, unknown>) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock("@/features/catalog/ProductCard", () => ({ ProductCard: () => null }));

const fallbackCases = [
  ["Calzado", "shoe"],
  ["Calzado Black Friday", "shoe"],
  ["Equipamiento y Accesorios", "bag"],
  ["Ropa", "shirt"],
  ["Zapatillas en Tendencia", "shoe"],
] as const;

function renderTile(tile: CategoryTile) {
  return render(<CategoryStrip tiles={[tile]} />);
}

describe("Home category image fallbacks", () => {
  it.each(fallbackCases)("uses the approved %s artwork when no product photo is available", (name, artwork) => {
    const { container } = renderTile({
      category: { categoryId: `category-${name}`, name },
      image: null,
      count: 0,
    });

    const tile = screen.getByRole("link", { name });
    expect(tile.querySelector(".desktop-artwork")?.getAttribute("src"))
      .toBe(`/figma/category-${artwork}.svg`);
    expect(tile.querySelector(".mobile-artwork")?.getAttribute("src"))
      .toBe(`/figma/category-${artwork}-mobile.svg`);
    expect(container.querySelector(".home-tile__fallback")).toBeNull();
  });

  it("keeps the real product photo in preference to category artwork", () => {
    const realImage = "https://images.example/real-category-product.webp";
    const { container } = renderTile({
      category: { categoryId: "category-calzado", name: "Calzado" },
      image: { url: realImage, alt: "Calzado real" },
      count: 1,
    });

    const tile = screen.getByRole("link", { name: "Calzado" });
    expect(tile.querySelector("img")?.getAttribute("src")).toBe(realImage);
    expect(tile.querySelector(".category-artwork")).toBeNull();
    expect(container.querySelector(".home-tile__fallback")).toBeNull();
  });

  it("uses the neutral fallback for an unknown category", () => {
    const { container } = renderTile({
      category: { categoryId: "category-unknown", name: "Deportes y bienestar" },
      image: null,
      count: 0,
    });

    const tile = screen.getByRole("link", { name: "Deportes y bienestar" });
    expect(tile.querySelector(".home-tile__fallback")).not.toBeNull();
    expect(tile.querySelector("img")).toBeNull();
    expect(container.querySelector(".category-artwork")).toBeNull();
  });
});
