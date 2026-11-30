import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SearchBox } from "../../src/features/catalog/SearchBox";

const navigation = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push }),
  useSearchParams: () => new URLSearchParams("categoryIds=running&sort=NAME_DESC&page=1"),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: {
    href: string;
    children: React.ReactNode;
  } & Record<string, unknown>) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const product = {
  productId: "p-running-mock",
  slug: "zapatillas-running-mock",
  name: "Zapatillas Running Air",
  categoryId: "running",
  brandId: "running-co",
  image: null,
};
const productsPayload = {
  data: [product],
  page: { number: 0, size: 3, totalElements: 1, totalPages: 1 },
  sort: null,
};
const filtersPayload = {
  categories: [{ categoryId: "running", name: "Running" }],
  brands: [{ brandId: "running-co", name: "Running Co." }],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-catalog-source": "MOCK" },
  });
}

function installFetch({ failProducts = false, failFilters = false } = {}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith("/api/catalog/products?")) {
      return failProducts
        ? jsonResponse({ code: "CATALOG_UNAVAILABLE" }, 503)
        : jsonResponse(productsPayload);
    }
    if (url === "/api/catalog/filters") {
      return failFilters
        ? jsonResponse({ code: "CATALOG_UNAVAILABLE" }, 503)
        : jsonResponse(filtersPayload);
    }
    throw new Error(`Unexpected request in SearchBox test: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("SearchBox suggestions (MOCK)", () => {
  it("links product, brand and category suggestions; ArrowDown/Escape preserve submit", async () => {
    installFetch();
    render(<SearchBox />);

    const search = screen.getByRole("searchbox", { name: "Buscar productos" });
    fireEvent.change(search, { target: { value: "running" } });
    const list = await screen.findByRole("list", { name: "Sugerencias de búsqueda" });
    const suggestions = within(list);
    const productLink = suggestions.getByRole("link", { name: "Zapatillas Running Air" });
    expect(productLink.getAttribute("href")).toBe("/productos/zapatillas-running-mock");
    expect(suggestions.getByRole("link", { name: "Marca Running Co." }).getAttribute("href"))
      .toBe("/catalogo?brandIds=running-co");
    expect(suggestions.getByRole("link", { name: "Running" }).getAttribute("href"))
      .toBe("/catalogo?categoryIds=running");

    fireEvent.focus(search);
    fireEvent.keyDown(search, { key: "ArrowDown" });
    expect(document.activeElement).toBe(productLink);
    fireEvent.keyDown(productLink, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("list", { name: "Sugerencias de búsqueda" })).toBeNull());
    expect(document.activeElement).toBe(search);

    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith(
      "/catalogo?categoryIds=running&sort=NAME_DESC&q=running",
    ));
  });

  it("keeps available brand and category suggestions when the products source fails", async () => {
    installFetch({ failProducts: true });
    render(<SearchBox />);

    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar productos" }), {
      target: { value: "running" },
    });
    const list = await screen.findByRole("list", { name: "Sugerencias de búsqueda" });
    const suggestions = within(list);
    expect(suggestions.getByRole("link", { name: "Marca Running Co." })).toBeTruthy();
    expect(suggestions.getByRole("link", { name: "Running" })).toBeTruthy();
    expect(suggestions.queryByRole("link", { name: "Zapatillas Running Air" })).toBeNull();
  });

  it("explains that suggestions are unavailable when both sources fail", async () => {
    installFetch({ failProducts: true, failFilters: true });
    render(<SearchBox />);

    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar productos" }), {
      target: { value: "running" },
    });
    await waitFor(() => expect(screen.getByRole("status").textContent)
      .toBe("Las sugerencias no están disponibles. Puedes buscar igualmente."));
  });
});
