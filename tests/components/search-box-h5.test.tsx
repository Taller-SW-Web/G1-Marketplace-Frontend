import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { SearchBox } from "../../src/features/catalog/SearchBox";
import type { ProductCardDTO } from "../../src/features/catalog/types";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  readCatalog: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams("categoryIds=calzado&page=2"),
}));

vi.mock("../../src/features/catalog/api", () => ({
  isCatalogPage: () => true,
  readCatalog: mocks.readCatalog,
}));

const products: ProductCardDTO[] = Array.from({ length: 8 }, (_, index) => ({
  productId: `product-${index}`,
  slug: `producto-${index}`,
  name: `Producto ${index}`,
  categoryId: "calzado",
  brandId: "marca",
  image: null,
}));

function page() {
  return {
    data: { data: products, page: { number: 0, size: 6, totalElements: 8, totalPages: 2 } },
    source: "REAL",
  };
}

async function advanceDebounce() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(250);
    await Promise.resolve();
  });
}

describe("H5 search suggestions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.push.mockReset();
    mocks.readCatalog.mockReset();
  });

  afterEach(() => vi.useRealTimers());

  it("debounces the exact F-007 query, limits results to six, and selects by keyboard", async () => {
    mocks.readCatalog.mockResolvedValue(page());
    render(<SearchBox />);
    const input = screen.getByRole("combobox", { name: "Buscar productos" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "ni" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    fireEvent.change(input, { target: { value: "nike" } });
    expect(mocks.readCatalog).not.toHaveBeenCalled();

    await advanceDebounce();
    expect(mocks.readCatalog).toHaveBeenCalledTimes(1);
    expect(mocks.readCatalog.mock.calls[0][0]).toBe("products?q=nike&page=0&pageSize=6");
    expect(screen.getAllByRole("option")).toHaveLength(6);

    const listbox = screen.getByRole("listbox", { name: "Sugerencias de productos" });
    expect(input.getAttribute("aria-controls")).toBe(listbox.id);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.getAttribute("aria-activedescendant")).toBe(`${listbox.id}-option-0`);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mocks.push).toHaveBeenCalledWith("/productos/producto-0");
  });

  it("keeps the visible search submit working when suggestions fail", async () => {
    mocks.readCatalog.mockRejectedValue(new Error("service unavailable"));
    render(<SearchBox />);
    const input = screen.getByRole("combobox", { name: "Buscar productos" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "nike" } });
    await advanceDebounce();

    expect(screen.queryByRole("listbox")).toBeNull();
    const submit = screen.getByRole("button", { name: "Buscar" });
    fireEvent.click(submit);
    expect(mocks.push).toHaveBeenCalledWith("/catalogo?categoryIds=calzado&q=nike");
  });

  it("Escape dismisses suggestions without clearing the query", async () => {
    mocks.readCatalog.mockResolvedValue(page());
    render(<SearchBox />);
    const input = screen.getByRole("combobox", { name: "Buscar productos" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "nike" } });
    await advanceDebounce();
    expect(screen.getByRole("listbox")).toBeTruthy();

    fireEvent.keyDown(input, { key: "Escape" });
    expect(input.getAttribute("value") ?? (input as HTMLInputElement).value).toBe("nike");
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("aborts the started request when the query changes", async () => {
    mocks.readCatalog.mockImplementation(() => new Promise(() => {}));
    render(<SearchBox />);
    const input = screen.getByRole("combobox", { name: "Buscar productos" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "ni" } });
    await advanceDebounce();

    expect(mocks.readCatalog).toHaveBeenCalledTimes(1);
    const firstSignal = mocks.readCatalog.mock.calls[0][2] as AbortSignal;
    expect(firstSignal.aborted).toBe(false);

    fireEvent.change(input, { target: { value: "nike" } });
    expect(firstSignal.aborted).toBe(true);
    await advanceDebounce();

    expect(mocks.readCatalog).toHaveBeenCalledTimes(2);
    expect(mocks.readCatalog.mock.calls[1][0]).toBe("products?q=nike&page=0&pageSize=6");
    const secondSignal = mocks.readCatalog.mock.calls[1][2] as AbortSignal;
    expect(secondSignal.aborted).toBe(false);
  });
});
