"use client";

import { useEffect } from "react";
import { reportClientError } from "@/shared/observability/client-error-reporter";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError(error, "global-error", { digest: error.digest });
  }, [error]);

  return (
    <html lang="es-PE">
      <body>
        <main className="container empty-state status-page">
          <h1>Ocurrió un problema inesperado</h1>
          <p role="alert">No pudimos mostrar esta pantalla. Inténtalo nuevamente en unos segundos.</p>
          <button type="button" className="button" onClick={reset}>
            Reintentar
          </button>
        </main>
      </body>
    </html>
  );
}
