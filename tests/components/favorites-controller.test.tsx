import { describe, expect, it, vi } from "vitest";
import { FavoritesController } from "../../src/features/wishlist/FavoritesController";
import { WishlistError } from "../../src/features/wishlist/api";
import type { FavoritesTransport } from "../../src/features/wishlist/transport";
import type { FavoriteProduct } from "../../src/features/wishlist/contract";

const products: FavoriteProduct[] = [1, 2, 3, 4].map(index => ({ productId: `P-${index}`, name: `Producto ${index}`, slug: `producto-${index}`, image: null, availability: "in_stock" }));
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
function setup(overrides: Partial<FavoritesTransport> = {}) {
  const transport: FavoritesTransport = { list: vi.fn(async () => [...products]), remove: vi.fn(async () => {}), save: vi.fn(async () => {}), ...overrides };
  const confirmed = vi.fn(), listed = vi.fn(), expired = vi.fn();
  const controller = new FavoritesController(transport, { confirmed, listed, expired });
  return { controller, transport, confirmed, listed, expired };
}

describe("favorites collection state machine", () => {
  it("preserves the last confirmed list when a later catalog read fails", async () => {
    const list = vi.fn().mockResolvedValueOnce(products).mockRejectedValueOnce(new WishlistError("CATALOG_UNAVAILABLE", 503));
    const { controller } = setup({ list });
    await controller.load(); await controller.load();
    expect(controller.getSnapshot().items).toEqual(products);
    expect(controller.getSnapshot().status).toBe("error");
    expect(controller.getSnapshot().queryError).toBeTruthy();
  });
  it.each(["__proto__", "constructor"])("supports contractual product ID %s without prototype collisions", async id => {
    const { controller, transport } = setup({ list: async () => [{ ...products[0], productId: id }] });
    await controller.load(); await controller.remove(id);
    expect(transport.remove).toHaveBeenCalledOnce();
    expect(controller.getSnapshot().undos[0].product.productId).toBe(id);
  });
  it("does not turn a catalog failure into an empty list and allows recovery", async () => {
    const list = vi.fn().mockRejectedValueOnce(new WishlistError("CATALOG_UNAVAILABLE", 503)).mockResolvedValue(products);
    const { controller } = setup({ list }); await controller.load();
    expect(controller.getSnapshot().status).toBe("error");
    await controller.load(); expect(controller.getSnapshot()).toMatchObject({ status: "ready", items: products });
  });
  it("only offers undo after confirmed DELETE and restores with POST", async () => {
    const deletion = deferred<void>();
    const { controller, transport, confirmed } = setup({ remove: () => deletion.promise }); await controller.load();
    const pending = controller.remove("P-1"); await controller.restore("P-1");
    expect(transport.save).not.toHaveBeenCalled(); expect(controller.getSnapshot().undos).toEqual([]);
    expect(controller.getSnapshot().pending["P-1"]).toBe("removing");
    deletion.resolve(); await pending; expect(confirmed).toHaveBeenCalledWith("P-1", false);
    await controller.restore("P-1"); expect(transport.save).toHaveBeenCalledTimes(1);
    expect(confirmed).toHaveBeenCalledWith("P-1", true);
  });
  it("rolls back only the rejected deletion, preserving a concurrent success", async () => {
    const rejected = deferred<void>(), success = deferred<void>();
    const { controller } = setup({ remove: id => id === "P-1" ? rejected.promise : success.promise }); await controller.load();
    const a = controller.remove("P-1"), b = controller.remove("P-2");
    success.resolve(); await b; rejected.reject(new WishlistError("INTERNAL_ERROR", 500)); await a;
    expect(controller.getSnapshot().items.map(item => item.productId)).toEqual(["P-1", "P-3", "P-4"]);
    expect(controller.getSnapshot().focus?.productId).toBe("P-1");
  });
  it("confirms an uncertain deletion with another idempotent DELETE, never races a restore", async () => {
    const remove = vi.fn().mockRejectedValueOnce(new WishlistError("RESULT_UNCERTAIN", 504)).mockResolvedValue(undefined);
    const { controller, transport } = setup({ remove }); await controller.load(); await controller.remove("P-1");
    expect(controller.getSnapshot().pending["P-1"]).toBe("remove-uncertain");
    await controller.restore("P-1"); expect(transport.save).not.toHaveBeenCalled();
    await controller.remove("P-1", true); expect(remove).toHaveBeenCalledTimes(2);
    expect(controller.getSnapshot().undos).toHaveLength(1);
  });
  it("pauses undo with interaction and starts queued timers only when visible", async () => {
    const { controller } = setup(); await controller.load();
    for (const product of products) await controller.remove(product.productId);
    controller.pauseUndo("P-1", true); controller.tick(5000);
    expect(controller.getSnapshot().undos.map(item => [item.product.productId, item.remaining])).toEqual([["P-1", 5000], ["P-4", 5000]]);
    controller.pauseUndo("P-1", false); controller.tick(5000); expect(controller.getSnapshot().undos).toEqual([]);
  });
  it("never reports a failed restoration as success", async () => {
    const { controller, confirmed } = setup({ save: async () => { throw new WishlistError("PRODUCT_NOT_AVAILABLE", 404); }, list: async () => [products[0]] });
    await controller.load(); await controller.remove("P-1"); await controller.restore("P-1");
    expect(controller.getSnapshot().items).toEqual([]);
    expect(controller.getSnapshot().notices.at(-1)?.title).toBe("No pudimos restaurar el producto");
    expect(confirmed).not.toHaveBeenCalledWith("P-1", true);
  });
  it("keeps an uncertain removal hidden and pending until replayed", async () => {
    const remove = vi.fn().mockRejectedValueOnce(new WishlistError("RESULT_UNCERTAIN", 504)).mockResolvedValue(undefined);
    const { controller, transport } = setup({ remove }); await controller.load(); await controller.remove("P-1");
    expect(controller.getSnapshot().items).toHaveLength(3);
    expect(controller.getSnapshot().pending["P-1"]).toBe("remove-uncertain");
    expect(transport.save).not.toHaveBeenCalled();
    await controller.remove("P-1", true); expect(remove).toHaveBeenCalledTimes(2);
    expect(controller.getSnapshot().pending["P-1"]).toBeUndefined();
    expect(controller.getSnapshot().undos).toHaveLength(1);
  });
  it.each(["PRODUCT_NOT_AVAILABLE"])("preserves favorite on %s restore failure", async code => {
    const { controller } = setup({ save: async () => { throw new WishlistError(code, 404); } });
    await controller.load(); await controller.remove("P-1"); await controller.restore("P-1");
    expect(controller.getSnapshot().items).toHaveLength(3);
    expect(controller.getSnapshot().notices.at(-1)?.kind).not.toBe("success");
  });
  it("ignores old queries after mutation and never resurrects removed products", async () => {
    const oldRead = deferred<FavoriteProduct[]>(); const list = vi.fn().mockResolvedValueOnce(products).mockReturnValueOnce(oldRead.promise);
    const { controller } = setup({ list }); await controller.load(); const query = controller.load(); await controller.remove("P-1");
    oldRead.resolve(products); await query; expect(controller.getSnapshot().items).toHaveLength(3);
  });
  it("purges private data and undo on 401", async () => {
    const { controller, expired } = setup({ remove: async () => { throw new WishlistError("UNAUTHORIZED", 401); } });
    await controller.load(); await controller.remove("P-1");
    expect(controller.getSnapshot()).toMatchObject({ expired: true, items: [], undos: [], notices: [], pending: {} });
    expect(expired).toHaveBeenCalledOnce();
  });
  it("ignores responses and callbacks after the session container is disposed", async () => {
    const pending = deferred<void>(); const { controller, confirmed } = setup({ remove: () => pending.promise });
    await controller.load(); const removing = controller.remove("P-1"); controller.dispose(); pending.resolve(); await removing;
    expect(confirmed).not.toHaveBeenCalled();
  });
});

describe("favorites cart integration state", () => {
  it("deduplicates pending additions and retains the favorite", async () => {
    const next = deferred<void>(); const addToCart = vi.fn(() => next.promise);
    const { controller } = setup({ addToCart }); await controller.load();
    const addition = controller.addToCart("P-1"); await controller.addToCart("P-1");
    expect(addToCart).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().pending["P-1"]).toBe("adding");
    next.resolve(); await addition;
    expect(controller.getSnapshot().items).toEqual(products);
    expect(controller.getSnapshot().notices[0].title).toBe("Producto agregado");
  });
  it("blocks additions after uncertainty even after list refresh or notice dismissal", async () => {
    const addToCart = vi.fn().mockRejectedValue(new WishlistError("CART_RESULT_UNCERTAIN", 504));
    const { controller } = setup({ addToCart }); await controller.load(); await controller.addToCart("P-1");
    controller.dismiss("cart:P-1"); await controller.load(); await controller.addToCart("P-1");
    expect(addToCart).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().pending["P-1"]).toBe("cart-uncertain");
    expect(controller.getSnapshot().items).toContainEqual(products[0]);
  });
  it("does not offer cart for the default adapter or add unavailable products", async () => {
    expect(setup().controller.canAddToCart).toBe(false);
    const addToCart = vi.fn(); const { controller } = setup({ addToCart,
      list: async () => [{ ...products[0], availability: "out_of_stock" }] });
    await controller.load(); await controller.addToCart("P-1"); expect(addToCart).not.toHaveBeenCalled();
  });
  it("keeps variant selection in favorites feedback and expires unauthorized sessions", async () => {
    const addToCart = vi.fn().mockRejectedValueOnce(new WishlistError("VARIANT_SELECTION_REQUIRED", 422, "/productos/producto-1"))
      .mockRejectedValueOnce(new WishlistError("UNAUTHORIZED", 401));
    const { controller, expired } = setup({ addToCart }); await controller.load(); await controller.addToCart("P-1");
    expect(controller.getSnapshot().notices[0].redirectUrl).toBe("/productos/producto-1");
    expect(controller.getSnapshot().variantSelection).toMatchObject({
      productId: "P-1",
      slug: "producto-1",
      name: "Producto 1",
    });
    controller.closeVariantSelection("P-1");
    expect(controller.getSnapshot().variantSelection).toBeNull();
    expect(controller.getSnapshot().notices).toHaveLength(0);
    await controller.addToCart("P-1"); expect(expired).toHaveBeenCalledOnce();
    expect(controller.getSnapshot().items).toEqual([]);
  });
  it("replaces variant selection with a success notice when completeVariantSelection runs", async () => {
    const addToCart = vi.fn().mockRejectedValueOnce(new WishlistError("VARIANT_SELECTION_REQUIRED", 422, "/productos/producto-1"));
    const { controller } = setup({ addToCart });
    await controller.load();
    await controller.addToCart("P-1");
    expect(controller.getSnapshot().variantSelection?.productId).toBe("P-1");

    controller.completeVariantSelection("P-1");
    const snap = controller.getSnapshot();
    expect(snap.variantSelection).toBeNull();
    expect(snap.items).toEqual(products);
    expect(snap.notices).toHaveLength(1);
    expect(snap.notices[0]).toMatchObject({
      id: "cart:P-1",
      kind: "success",
      title: "Producto agregado",
    });
  });
});
