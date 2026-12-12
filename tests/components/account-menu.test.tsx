import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountMenu } from "../../src/features/auth/AccountMenu";
import { useAuth } from "../../src/features/auth/AuthProvider";

vi.mock("../../src/features/auth/AuthProvider", () => ({ useAuth: vi.fn() }));
vi.mock("../../src/features/auth/client", () => ({ announceSessionChange: vi.fn(), authCall: vi.fn() }));
vi.mock("../../src/features/auth/CheckoutLogoutDialog", () => ({
  CheckoutLogoutDialog: ({ opened }: { opened: boolean }) => opened ? <div data-testid="checkout-logout-confirmation" /> : null,
}));

describe("authenticated account navigation", () => {
  beforeEach(() => vi.mocked(useAuth).mockReset());

  it("links an authenticated customer to their order history", () => {
    vi.mocked(useAuth).mockReturnValue({
      enabled: true,
      busy: false,
      session: { authenticated: true, user: { nombreCompleto: "Fernando Saire" } },
      sync: async () => {},
    } as ReturnType<typeof useAuth>);

    render(<AccountMenu />);

    fireEvent.click(screen.getByText("Fernando"));
    fireEvent.click(screen.getByText("Mi cuenta"));
    expect(screen.getByRole("link", { name: "Mis pedidos" }).getAttribute("href")).toBe("/mis-pedidos");
    expect(screen.getByText("Fernando Saire")).toBeTruthy();
  });

  it("does not show private order navigation while unauthenticated", () => {
    vi.mocked(useAuth).mockReturnValue({
      enabled: true, busy: false, session: { authenticated: false }, sync: async () => {},
    } as ReturnType<typeof useAuth>);

    render(<AccountMenu />);

    expect(screen.queryByRole("link", { name: "Mis pedidos" })).toBeNull();
    expect(screen.getByRole("link", { name: "Ingresar" }).getAttribute("href")).toBe("/login");
    expect(screen.getByRole("link", { name: "Registrarse" }).getAttribute("href")).toBe("/registro");
  });

  it("closes the account dropdown and keeps the confirmation outside details during checkout", () => {
    window.history.pushState({}, "", "/checkout");
    vi.mocked(useAuth).mockReturnValue({
      enabled: true,
      busy: false,
      session: { authenticated: true, user: { nombreCompleto: "Fernando Saire" } },
      sync: async () => {},
    } as ReturnType<typeof useAuth>);
    const onNavigate = vi.fn();
    const { container } = render(<AccountMenu onNavigate={onNavigate} />);
    const details = container.querySelector<HTMLDetailsElement>("details.marketplace-account")!;
    fireEvent.click(screen.getByText("Fernando"));
    expect(details.open).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    const confirmation = screen.getByTestId("checkout-logout-confirmation");
    expect(details.open).toBe(false);
    expect(details.contains(confirmation)).toBe(false);
    expect(onNavigate).toHaveBeenCalledOnce();
    window.history.pushState({}, "", "/");
  });
});
