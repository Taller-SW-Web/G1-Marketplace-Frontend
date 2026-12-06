import { NextRequest } from "next/server";
import { marketplaceApiEndpoint, marketplaceApiFetch } from "@/shared/server/marketplace-url";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ path: string[] }> };

async function forward(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  const joinedPath = path.join("/");

  // Endpoints válidos: "current", "current/items", "items", "current/merge-anonymous", "items/:sku", "items/:sku/move-to-wishlist"
  const isDirect = ["current", "current/items", "items", "current/merge-anonymous", "merge-anonymous"].includes(joinedPath);
  const isItemBySku = path.length === 3 && path[0] === "current" && path[1] === "items" && path[2].length > 0;
  const isItemBySkuShort = path.length === 2 && path[0] === "items" && path[1].length > 0;
  const isMoveToWishlist =
    (path.length === 4 && path[0] === "current" && path[1] === "items" && path[3] === "move-to-wishlist") ||
    (path.length === 3 && path[0] === "items" && path[2] === "move-to-wishlist");

  if (!isDirect && !isItemBySku && !isItemBySkuShort && !isMoveToWishlist) {
    return Response.json({ error: { code: "NOT_FOUND" } }, { status: 404 });
  }

  try {
    const backendEndpoint = isMoveToWishlist
      ? (path[0] === "items"
          ? `current/items/${encodeURIComponent(path[1])}/move-to-wishlist`
          : `current/items/${encodeURIComponent(path[2])}/move-to-wishlist`)
      : isItemBySkuShort
        ? `current/items/${encodeURIComponent(path[1])}`
        : joinedPath === "items"
          ? "current/items"
          : joinedPath;
    const url = marketplaceApiEndpoint(`/api/v1/carts/${backendEndpoint}`);

    const headers = new Headers({
      Accept: "application/json",
    });

    if (request.method !== "GET") {
      const expectedOrigin = process.env.G1_WEB_ORIGIN ??
        (process.env.NODE_ENV !== "production" ? "http://127.0.0.1:3000" : "");
      let validOrigin = false;
      try {
        const parsed = new URL(expectedOrigin);
        validOrigin = parsed.origin === expectedOrigin &&
          (parsed.protocol === "https:" || (process.env.NODE_ENV !== "production" &&
            parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname)));
      } catch {
        validOrigin = false;
      }
      if (!validOrigin) {
        return Response.json({ error: { code: "AUTH_UNAVAILABLE" } }, { status: 503 });
      }
      if (request.headers.get("origin") !== expectedOrigin || request.headers.get("sec-fetch-site") === "cross-site") {
        return Response.json({ error: { code: "FORBIDDEN" } }, { status: 403 });
      }
      headers.set("Origin", expectedOrigin);
      const fetchSite = request.headers.get("sec-fetch-site");
      if (fetchSite) headers.set("Sec-Fetch-Site", fetchSite);
    }

    // Preserve explicit authentication; anonymous requests use the BFF cart session.
    const authorization = request.headers.get("authorization");
    if (authorization) headers.set("Authorization", authorization);

    const cookie = request.headers.get("cookie");
    if (cookie) headers.set("Cookie", cookie);

    const ifMatch = request.headers.get("if-match");
    if (ifMatch) headers.set("If-Match", ifMatch);

    let body: string | undefined;
    const isBodylessPost = joinedPath.includes("merge-anonymous") || joinedPath.includes("move-to-wishlist");
    if ((request.method === "POST" || request.method === "PATCH") && !isBodylessPost) {
      const contentType = request.headers.get("content-type") || "";
      if (!contentType.toLowerCase().includes("application/json")) {
        return Response.json(
          { error: { code: "UNSUPPORTED_CONTENT_TYPE" } },
          { status: 415 },
        );
      }
      body = await request.text();
      if (body.length > 16_384) {
        return Response.json(
          { error: { code: "PAYLOAD_TOO_LARGE" } },
          { status: 413 },
        );
      }
      try {
        JSON.parse(body);
      } catch {
        return Response.json(
          { error: { code: "BAD_REQUEST", message: "Invalid JSON payload" } },
          { status: 400 },
        );
      }
      headers.set("Content-Type", "application/json");
    }

    const upstream = await marketplaceApiFetch(url, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
    });

    const responseBody = await upstream.text();
    if (upstream.status !== 204 && responseBody.trim().length > 0) {
      try {
        JSON.parse(responseBody);
      } catch {
        return Response.json(
          { error: { code: "INVALID_BACKEND_RESPONSE" } },
          { status: 502, headers: { "Cache-Control": "no-store" } },
        );
      }
    }

    const responseHeaders = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });

    const setCookie = upstream.headers.get("set-cookie");
    if (setCookie) {
      responseHeaders.set("Set-Cookie", setCookie);
    }
    const xCartVersion = upstream.headers.get("x-cart-version");
    if (xCartVersion) {
      responseHeaders.set("X-Cart-Version", xCartVersion);
    }

    // 204/205 no admiten cuerpo: un cuerpo vacío haría lanzar a Response y se vería como un 503 falso.
    const noBody = upstream.status === 204 || upstream.status === 205;
    return new Response(noBody ? null : responseBody, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return Response.json(
      { error: { code: "CART_BACKEND_UNAVAILABLE" } },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;
