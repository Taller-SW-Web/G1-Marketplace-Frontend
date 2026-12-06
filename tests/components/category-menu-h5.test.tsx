import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CategoryMenu } from "../../src/shared/ui/CategoryMenu";

const mocks = vi.hoisted(() => ({ useCatalog: vi.fn() }));

vi.mock("../../src/features/catalog/useCatalog", () => ({ useCatalog: mocks.useCatalog }));
vi.mock("../../src/features/auth/AccountMenu", () => ({
  AccountMenu: () => <a href="/login">Mi cuenta</a>,
}));

const categories = [
  { categoryId: "calzado", name: "Calzado" },
  { categoryId: "ropa", name: "Ropa" },
];

beforeEach(() => {
  mocks.useCatalog.mockReturnValue({
    state: { status: "ready", data: { categories, featuredProducts: [] } },
    retry: vi.fn(),
  });
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

describe("H5 category menu", () => {
  it("opens the desktop disclosure with active-category URLs and returns focus on Escape", async () => {
    render(<CategoryMenu />);
    const trigger = screen.getByRole("button", { name: /Explorar categorías/ });
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    await waitFor(() => expect(trigger.getAttribute("aria-expanded")).toBe("true"));

    const panel = screen.getByRole("region", { name: "Explorar categorías" });
    const calzado = within(panel).getByRole("link", { name: "Calzado" });
    expect(calzado.getAttribute("href")).toBe("/catalogo?categoryIds=calzado");
    await waitFor(() => expect(document.activeElement).toBe(calzado));
    fireEvent.keyDown(calzado, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("region", { name: "Explorar categorías" })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("opens a modal mobile drawer and restores focus when it closes", async () => {
    render(<CategoryMenu />);
    const trigger = screen.getByRole("button", { name: "Abrir menú de categorías" });
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Explorar categorías" });
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(within(dialog).getByRole("link", { name: "Ropa" }).getAttribute("href"))
      .toBe("/catalogo?categoryIds=ropa");

    fireEvent.click(within(dialog).getByRole("button", { name: "Cerrar menú" }));
    await waitFor(() => expect(dialog.hasAttribute("open")).toBe(false));
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });
});
