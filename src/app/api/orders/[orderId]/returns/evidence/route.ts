import { NextRequest } from "next/server";
import { guardReturns, MAX_PROXY_EVIDENCE_BYTES, relayReturns, returnsError } from "../../../returns-proxy";

export const dynamic = "force-dynamic";

const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

export async function POST(request: NextRequest, context: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await context.params;
  const stop = guardReturns(request, orderId, true);
  if (stop) return stop;
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data") || declared > MAX_PROXY_EVIDENCE_BYTES + 4096) {
    return returnsError(400, "EVIDENCE_FILE_INVALID");
  }
  let file: FormDataEntryValue | null;
  try { file = (await request.formData()).get("file"); } catch { return returnsError(400, "EVIDENCE_FILE_INVALID"); }
  if (!(file instanceof File) || file.size < 1 || file.size > MAX_PROXY_EVIDENCE_BYTES || !TYPES.has(file.type)) {
    return returnsError(400, "EVIDENCE_FILE_INVALID");
  }
  // Rebuild the form so only the validated file part reaches the BFF.
  const form = new FormData();
  form.append("file", file, "evidencia");
  return relayReturns(request, `/api/v1/orders/${encodeURIComponent(orderId)}/returns/evidence`, {
    method: "POST", body: form, origin: request.nextUrl.origin,
  }, 40_000);
}
