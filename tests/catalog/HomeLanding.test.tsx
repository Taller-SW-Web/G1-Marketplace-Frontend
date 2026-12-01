import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HomeLanding } from "../../src/features/home/HomeLanding";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: {
    href: string;
    children: React.ReactNode;
  } & Record<string, unknown>) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
vi.mock("../../src/features/catalog/ProductCard", () => ({
  ProductCard: () => null,
}));

afterEach(() => vi.unstubAllGlobals());

const homePayload = {
  categories: [{ categoryId: "running", name: "Running disponible" }],
  featuredProducts: [],
};
const product = {
  productId: "p-mock-home",
  slug: "zapatillas-running-mock",
  name: "Zapatillas Running Mock",
  categoryId: "running",
  brandId: "marca-mock",
  image: { alt: "Zapatillas Running Mock", url: "/fixtures/product-0.svg" },
};
const productsPayload = {
  data: [product],
  page: { number: 0, size: 48, totalElements: 1, totalPages: 1 },
  sort: null,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "x-catalog-source": "MOCK",
    },
  });
}

function installPartialFailure(failedSource: "home" | "products", pendingRetry?: Promise<Response>) {
  let homeRequests = 0;
  let productsRequests = 0;
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/api/catalog/home") {
      homeRequests += 1;
      if (failedSource === "home") {
        if (homeRequests === 1) return jsonResponse({ code: "CATALOG_UNAVAILABLE" }, 503);
        if (pendingRetry) return pendingRetry;
      }
      return jsonResponse(homePayload);
    }
    if (url.startsWith("/api/catalog/products?")) {
      productsRequests += 1;
      if (failedSource === "products") {
        if (productsRequests === 1) return jsonResponse({ code: "CATALOG_UNAVAILABLE" }, 503);
        if (pendingRetry) return pendingRetry;
      }
      return jsonResponse(productsPayload);
    }
    throw new Error(`Unexpected local request: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return {
    requests: () => ({ home: homeRequests, products: productsRequests }),
  };
}

describe("HomeLanding partial source failures (MOCK)", () => {
  it("shows the home failure and retries it without refetching products", async () => {
    const calls = installPartialFailure("home");
    const { container } = render(<HomeLanding />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Inicio:");
    expect(container.querySelector(
      '.hero-slide.is-active .hero-slide__art img[src="/fixtures/product-0.svg"]',
    )).not.toBeNull();
    expect(calls.requests()).toEqual({ home: 1, products: 1 });

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
      expect(calls.requests()).toEqual({ home: 2, products: 1 });
    });
  });

  it("shows the products failure and retries it without refetching home", async () => {
    const calls = installPartialFailure("products");
    render(<HomeLanding />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Productos del inicio:");
    expect(screen.getByText("Running disponible")).toBeTruthy();
    expect(calls.requests()).toEqual({ home: 1, products: 1 });

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
      expect(calls.requests()).toEqual({ home: 1, products: 2 });
    });
  });

  it.each([
    {
      failedSource: "home" as const,
      visibleSections: ["Destacados de Inka Athletics", "Destacados para ti"],
      recoveredSection: "Compra por categoría",
      requests: { home: 2, products: 1 },
      payload: homePayload,
    },
    {
      failedSource: "products" as const,
      visibleSections: ["Compra por categoría"],
      recoveredSection: "Destacados para ti",
      requests: { home: 1, products: 2 },
      payload: productsPayload,
    },
  ])("keeps loaded sections mounted while the $failedSource retry is pending", async ({
    failedSource, visibleSections, recoveredSection, requests, payload,
  }) => {
    const retry = Promise.withResolvers<Response>();
    const calls = installPartialFailure(failedSource, retry.promise);
    render(<HomeLanding />);

    const sections = await Promise.all(visibleSections.map((name) => screen.findByRole("region", { name })));
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(calls.requests()).toEqual(requests));

    expect(screen.getByRole("status").textContent).toBe("Cargando el resto de Inicio…");
    for (const [index, name] of visibleSections.entries()) {
      expect(screen.getByRole("region", { name })).toBe(sections[index]);
    }
    expect(screen.queryByRole("region", { name: recoveredSection })).toBeNull();

    retry.resolve(jsonResponse(payload));
    await screen.findByRole("region", { name: recoveredSection });
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(calls.requests()).toEqual(requests);
  });
});
