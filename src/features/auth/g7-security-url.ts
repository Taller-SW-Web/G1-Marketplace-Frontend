import { g7RecoveryUrl } from "./g7-recovery-url";

// La verificación en dos pasos (MFA) se administra en G7 Seguridad: su pantalla
// «Seguridad de la cuenta» vive en el mismo origen que la recuperación de contraseña.
// Se deriva de esa misma variable, validada igual (https, sin datos de usuario), y no
// lleva query ni fragmento.
export function g7SecurityUrl(raw: string | undefined, environment: string | undefined): string | null {
  const recovery = g7RecoveryUrl(raw, environment);
  if (!recovery) return null;
  const url = new URL(recovery);
  url.search = "";
  url.hash = "";
  url.pathname = "/mi-cuenta/seguridad";
  return url.href;
}

// «Mis datos»: entrada a G7 Seguridad (inicio de sesión de su portal), derivada de la misma variable validada.
export function g7ProfileUrl(raw: string | undefined, environment: string | undefined): string | null {
  const recovery = g7RecoveryUrl(raw, environment);
  if (!recovery) return null;
  const url = new URL(recovery);
  url.search = "";
  url.hash = "";
  url.pathname = "/login";
  return url.href;
}
