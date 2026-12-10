import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = async (
  err,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { captureFrontendErrorToSentry } = await import(
    "./shared/observability/sentry-server"
  );
  const errorObj = err instanceof Error ? err : new Error(String(err));
  const digest =
    typeof err === "object" && err !== null && "digest" in err && typeof err.digest === "string"
      ? err.digest
      : undefined;

  await captureFrontendErrorToSentry(
    {
      name: errorObj.name || "Error",
      message: errorObj.message || "Unhandled Next.js server error",
      stack: errorObj.stack,
    },
    {
      surface: "server",
      source: "next-on-request-error",
      pathname: request.path,
      method: request.method,
      digest,
      routeType: context.routeType,
    },
  );
};
