import { describe, expect, it } from "vitest";
import { g7SecurityUrl } from "../../src/features/auth/g7-security-url";

describe("G7 account security entry", () => {
  it("derives the security page from the validated recovery entry, without query or fragment", () => {
    expect(g7SecurityUrl("https://g7.example.test/recuperar-contrasena", "production"))
      .toBe("https://g7.example.test/mi-cuenta/seguridad");
    expect(g7SecurityUrl("http://127.0.0.1:4000/recuperar-contrasena", "test"))
      .toBe("http://127.0.0.1:4000/mi-cuenta/seguridad");
  });

  it("returns null when the G7 entry is missing or unsafe", () => {
    for (const unsafe of [
      undefined,
      "",
      "https://g7.example.test/recuperar-contrasena?token=fixture",
      "https://user@g7.example.test/recuperar-contrasena",
      "http://g7.example.test/recuperar-contrasena",
      "https://g7.example.test/otra-ruta",
    ]) expect(g7SecurityUrl(unsafe, "production")).toBeNull();
  });
});
