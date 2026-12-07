import { relayEmailEvent } from "@/lib/newsletter-api";

export const dynamic = "force-dynamic";

const MAX_BYTES = 64 * 1024;

/** Delivery events of Resend. The API checks the signature; nothing is trusted here. */
export async function POST(request: Request) {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (!Number.isFinite(declared) || declared > MAX_BYTES) return new Response(null, { status: 413 });
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BYTES) return new Response(null, { status: 413 });
  const status = await relayEmailEvent(body, request.headers);
  return new Response(null, { status: [204, 400, 401].includes(status) ? status : 503 });
}
