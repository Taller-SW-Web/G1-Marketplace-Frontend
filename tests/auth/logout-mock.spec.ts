import { test, expect } from "@playwright/test";

// Browser/UI integration with intercepted auth responses, not a real BFF or security provider.
test("checkout cancel keeps the session and restores focus on desktop and mobile", async ({ page }) => {
  let logoutCalls = 0;
  await page.route("**/api/v1/auth/**", async route => {
    if (route.request().url().endsWith("/logout")) logoutCalls++;
    await route.fulfill({ json: { authenticated: true, scope: "fixture-a", user: { id: "11111111-1111-4111-8111-111111111111", nombreCompleto: "Cuenta fixture", roles: ["CLIENTE"] } } });
  });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/checkout");
    if (width < 768) await page.getByRole("button", { name: "Abrir menú" }).click();
    await page.getByRole("banner").getByText("Cuenta", { exact: true }).filter({ visible: true }).click();
    const trigger = page.getByRole("button", { name: "Cerrar sesión", exact: true });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "¿Cerrar sesión?" });
    await expect(dialog.getByRole("button", { name: "Continuar checkout" })).toBeFocused();
    if (width < 768) await expect(page.getByRole("dialog", { name: "Menú" })).not.toBeVisible();
    if (width === 1440) await dialog.getByRole("button", { name: "Continuar checkout" }).click();
    else await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    if (width < 768) {
      const menuTrigger = page.getByRole("button", { name: "Abrir menú" });
      await expect(menuTrigger).toBeFocused();
      await menuTrigger.click();
      await expect(page.getByRole("dialog", { name: "Menú" }).getByText("Cuenta", { exact: true })).toBeVisible();
    } else {
      await expect(page.locator(".marketplace-desktop-account > details > summary.marketplace-account-trigger")).toBeFocused();
      await expect(page.locator(".marketplace-desktop-account .marketplace-account-trigger")).toContainText("Cuenta");
    }
    expect(logoutCalls).toBe(0);
  }
});

test("pending and failed logout allow retry; local closure reports remote revocation pending", async ({ page }) => {
  let authenticated = true;
  let calls = 0;
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/auth/**", async route => {
    if (route.request().url().endsWith("/logout")) {
      calls++;
      if (calls === 1) { await pending; await route.fulfill({ status: 503, json: { code: "AUTH_UNAVAILABLE" } }); return; }
      authenticated = false;
      await route.fulfill({ json: { authenticated: false, remoteRevocationPending: true } }); return;
    }
    await route.fulfill({ json: authenticated ? { authenticated: true, scope: "fixture-a", user: { id: "11111111-1111-4111-8111-111111111111", nombreCompleto: "Cuenta fixture", roles: ["CLIENTE"] } } : { authenticated: false, scope: "anonymous" } });
  });
  await page.goto("/checkout");
  if ((page.viewportSize()?.width ?? 768) < 768) await page.getByRole("button", { name: "Abrir menú" }).click();
  await page.getByRole("banner").getByText("Cuenta", { exact: true }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "¿Cerrar sesión?" });
  await dialog.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(dialog.getByRole("status")).toHaveText("Cerrando sesión…");
  await expect(dialog.getByRole("button", { name: "Continuar checkout" })).toBeDisabled();
  await page.keyboard.press("Escape"); await expect(dialog).toBeVisible();
  release();
  await expect(dialog.getByRole("alert")).toContainText("No pudimos confirmar");
  await expect(dialog.getByRole("button", { name: "Cerrar sesión", exact: true })).toBeEnabled();
  await dialog.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\?sesion=cierre-local$/);
  await expect(page.getByRole("status").filter({ hasText: "No pudimos confirmar la revocación remota" })).toBeVisible();
  if ((page.viewportSize()?.width ?? 768) < 768) await page.getByRole("button", { name: "Abrir menú" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Ingresar", exact: true })).toBeVisible();
  expect(calls).toBe(2);
});
