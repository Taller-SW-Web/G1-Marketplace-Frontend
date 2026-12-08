import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { FavoritesExperience } from "@/features/wishlist/FavoritesExperience";
import { FavoritesController } from "@/features/wishlist/FavoritesController";
import { WishlistError } from "@/features/wishlist/api";
import type { FavoriteProduct } from "@/features/wishlist/contract";

const mockAddItem = vi.fn();
let mockIsBusy = false;

vi.mock("@/features/cart/useAddCartItem", () => ({
  useAddCartItem: ({ onSuccess, onError }: { onSuccess?: () => void; onError?: (res: { message?: string }) => void }) => ({
    isBusy: mockIsBusy,
    addItem: async (payload: unknown, presentation: unknown) => {
      const result = await mockAddItem(payload, presentation);
      if (result?.success) onSuccess?.();
      else onError?.(result ?? { message: "No pudimos agregar" });
    },
  }),
}));

vi.mock("@/features/catalog/components/ProductCommerce", () => ({
  ProductCommerce: ({
    productId,
    slug,
    onAdd,
  }: {
    productId: string;
    slug: string;
    onAdd: (payload: { sku: string; productId: string; quantity: number }) => void;
  }) => (
    <div data-testid="mock-product-commerce" data-slug={slug}>
      <button
        type="button"
        onClick={() => onAdd({ sku: "ADI-COPA-42", productId, quantity: 1 })}
      >
        Confirmar talla 42
      </button>
    </div>
  ),
}));

const sampleProducts: FavoriteProduct[] = [
  {
    productId: "32a4172c-81b2-b643-1d0f-ae66f627f2ef",
    name: "adidas Copa Pure 2 League FG",
    slug: "adidas-copa-pure-2-league-fg",
    image: { url: "https://cdn.example.test/copa.png", alt: "adidas Copa Pure 2 League FG" },
    availability: "in_stock",
    brandLabel: "ADIDAS",
    price: { amount: 299, currency: "PEN" },
  },
];

describe("FavoriteVariantDialog inside FavoritesExperience (F-039)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAddItem.mockReset();
    mockIsBusy = false;
    // jsdom no implementa showModal/close nativamente en HTMLDialogElement
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement, returnValue = "") {
      this.returnValue = returnValue;
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    });
  });

  it("opens native variant dialog instead of error banner and preserves favorite on success", async () => {
    mockAddItem.mockResolvedValueOnce({ success: true });
    const controller = new FavoritesController({
      list: async () => sampleProducts,
      save: async () => undefined,
      remove: async () => undefined,
      addToCart: vi.fn().mockRejectedValueOnce(
        new WishlistError("VARIANT_SELECTION_REQUIRED", 422, "/productos/adidas-copa-pure-2-league-fg"),
      ),
    });
    await controller.load();

    const { rerender } = render(<FavoritesExperience state={controller.getSnapshot()} controller={controller} />);
    await controller.addToCart(sampleProducts[0].productId);
    rerender(<FavoritesExperience state={controller.getSnapshot()} controller={controller} />);

    expect(screen.queryByText("No pudimos agregar el producto")).toBeNull();
    const dialogHeading = screen.getByRole("heading", { level: 1, name: "adidas Copa Pure 2 League FG" });
    const dialog = dialogHeading.closest("dialog");
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute("closedby")).toBe("any");
    expect(dialog?.hasAttribute("open")).toBe(true);
    expect(screen.getByRole("link", { name: "Ver ficha completa" }).getAttribute("href")).toBe(
      "/productos/adidas-copa-pure-2-league-fg?returnTo=%2Ffavoritos",
    );

    fireEvent.click(screen.getByRole("button", { name: "Confirmar talla 42" }));

    await waitFor(() => {
      expect(mockAddItem).toHaveBeenCalledWith(
        { sku: "ADI-COPA-42", productId: sampleProducts[0].productId, quantity: 1 },
        { name: "adidas Copa Pure 2 League FG", imageUrl: "https://cdn.example.test/copa.png" },
      );
    });

    rerender(<FavoritesExperience state={controller.getSnapshot()} controller={controller} />);
    expect(controller.getSnapshot().variantSelection).toBeNull();
    expect(controller.getSnapshot().items).toHaveLength(1);
    expect(screen.getByText("Producto agregado")).toBeTruthy();
  });

  it("blocks close, cancel, navigation, backdrop, and Esc dismissal while add-to-cart is in flight", async () => {
    mockIsBusy = true;
    const controller = new FavoritesController({
      list: async () => sampleProducts,
      save: async () => undefined,
      remove: async () => undefined,
      addToCart: vi.fn().mockRejectedValueOnce(
        new WishlistError("VARIANT_SELECTION_REQUIRED", 422, "/productos/adidas-copa-pure-2-league-fg"),
      ),
    });
    await controller.load();
    await controller.addToCart(sampleProducts[0].productId);

    render(<FavoritesExperience state={controller.getSnapshot()} controller={controller} />);

    const closeBtn = screen.getByRole("button", { name: "Cerrar selector de variante" });
    const cancelBtn = screen.getByRole("button", { name: "Cancelar" });
    const dialog = closeBtn.closest("dialog")!;

    expect(closeBtn.hasAttribute("disabled")).toBe(true);
    expect(cancelBtn.hasAttribute("disabled")).toBe(true);
    expect(dialog.getAttribute("closedby")).toBe("none");
    expect(screen.queryByRole("link", { name: "Ver ficha completa" })).toBeNull();
    expect(screen.getByText("Ver ficha completa").getAttribute("aria-disabled")).toBe("true");

    const cancelEvent = new Event("cancel", { cancelable: true });
    dialog.dispatchEvent(cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(controller.getSnapshot().variantSelection).not.toBeNull();
  });

  it("closes cleanly without leaving an error banner when user cancels", async () => {
    const controller = new FavoritesController({
      list: async () => sampleProducts,
      save: async () => undefined,
      remove: async () => undefined,
      addToCart: vi.fn().mockRejectedValueOnce(
        new WishlistError("VARIANT_SELECTION_REQUIRED", 422, "/productos/adidas-copa-pure-2-league-fg"),
      ),
    });
    await controller.load();
    await controller.addToCart(sampleProducts[0].productId);

    const { rerender } = render(<FavoritesExperience state={controller.getSnapshot()} controller={controller} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    rerender(<FavoritesExperience state={controller.getSnapshot()} controller={controller} />);

    expect(controller.getSnapshot().variantSelection).toBeNull();
    expect(controller.getSnapshot().notices).toHaveLength(0);
    expect(screen.queryByText("No pudimos agregar el producto")).toBeNull();
  });
});
