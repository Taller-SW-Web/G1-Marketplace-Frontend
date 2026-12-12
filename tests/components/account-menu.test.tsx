import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountMenu } from "../../src/features/auth/AccountMenu";
import { useAuth } from "../../src/features/auth/AuthProvider";

vi.mock("../../src/features/auth/AuthProvider", () => ({ useAuth: vi.fn() }));
vi.mock("../../src/features/auth/client", () => ({ announceSessionChange: vi.fn(), authCall: vi.fn() }));
vi.mock("../../src/features/auth/CheckoutLogoutDialog", () => ({ CheckoutLogoutDialog: () => null }));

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

  it("links to the G7 account security page (MFA) only when the G7 entry is configured", () => {
    vi.mocked(useAuth).mockReturnValue({
      enabled: true,
      busy: false,
      session: { authenticated: true, user: { nombreCompleto: "Fernando Saire" } },
      sync: async () => {},
    } as ReturnType<typeof useAuth>);

    vi.stubEnv("NEXT_PUBLIC_G7_RECOVERY_URL", "https://g7.example.test/recuperar-contrasena");
    const { unmount } = render(<AccountMenu />);
    fireEvent.click(screen.getByText("Fernando"));
    const link = screen.getByRole("link", { name: "Seguridad de la cuenta" });
    expect(link.getAttribute("href")).toBe("https://g7.example.test/mi-cuenta/seguridad");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.getAttribute("referrerpolicy")).toBe("no-referrer");
    unmount();

    vi.stubEnv("NEXT_PUBLIC_G7_RECOVERY_URL", "");
    render(<AccountMenu />);
    fireEvent.click(screen.getByText("Fernando"));
    expect(screen.queryByRole("link", { name: "Seguridad de la cuenta" })).toBeNull();
    vi.unstubAllEnvs();
  });

  it("shows the name under «Mi cuenta» and a «Mis datos» link to the G7 portal login", () => {
    vi.mocked(useAuth).mockReturnValue({
      enabled: true,
      busy: false,
      session: { authenticated: true, user: { nombreCompleto: "Fernando Saire" } },
      sync: async () => {},
    } as ReturnType<typeof useAuth>);

    vi.stubEnv("NEXT_PUBLIC_G7_RECOVERY_URL", "https://g7.example.test/recuperar-contrasena");
    const { unmount } = render(<AccountMenu />);
    fireEvent.click(screen.getByText("Fernando"));
    const profile = screen.getByText("Mi cuenta").closest("details");
    expect(profile?.hasAttribute("open")).toBe(true);
    expect(screen.getByText("Fernando Saire")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Mis datos" });
    expect(link.getAttribute("href")).toBe("https://g7.example.test/login");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    unmount();

    vi.stubEnv("NEXT_PUBLIC_G7_RECOVERY_URL", "");
    render(<AccountMenu />);
    fireEvent.click(screen.getByText("Fernando"));
    expect(screen.queryByRole("link", { name: "Mis datos" })).toBeNull();
    vi.unstubAllEnvs();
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
});
