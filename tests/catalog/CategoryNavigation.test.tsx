import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CategoryNavigation } from "../../src/features/catalog/CategoryNavigation";

type Category = { categoryId: string; name: string };

const home = (categories: Category[]) =>
  Response.json(
    { categories, featuredProducts: [] },
    { headers: { "x-catalog-source": "MOCK" } },
  );

afterEach(() => vi.unstubAllGlobals());

describe("CategoryNavigation · FE #185", () => {
  it("oculta las dos categorías de QA de G6 en la barra", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => home([
      { categoryId: "running", name: "Running" },
      { categoryId: "127dea28-522a-444b-a52a-74538322f8fd", name: "QA - Categoria 1" },
      { categoryId: "entrenamiento", name: "Entrenamiento" },
      { categoryId: "18c2521c-2a13-4571-9b0c-e0575436db26", name: "QA - Categoria 2" },
    ])));

    render(<CategoryNavigation />);

    await screen.findByText("Running");
    await screen.findByText("Entrenamiento");
    expect(screen.queryByText("QA - Categoria 1")).toBeNull();
    expect(screen.queryByText("QA - Categoria 2")).toBeNull();
  });

  it("no oculta categorías normales cuando no hay QA", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => home([
      { categoryId: "running", name: "Running" },
      { categoryId: "entrenamiento", name: "Entrenamiento" },
    ])));

    render(<CategoryNavigation />);

    await screen.findByText("Running");
    await screen.findByText("Entrenamiento");
  });

  it("renderiza sin enlaces de categoría mientras la home carga", () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      return new Promise<Response>((resolve) => {
        setTimeout(() => resolve(home([])), 50);
      });
    }));

    render(<CategoryNavigation />);
    expect(screen.queryByText("Running")).toBeNull();
    expect(screen.queryByRole("link", { name: /Todo el catálogo/i })).not.toBeNull();
  });
});
