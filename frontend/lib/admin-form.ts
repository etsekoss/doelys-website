import "server-only";

export async function readBoundedBody(request: Request, maximum: number): Promise<ArrayBuffer | Response> {
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  let bytes = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maximum) { await reader.cancel(); return new Response(null, { status: 413 }); }
      chunks.push(value);
    }
    const body = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    return body.buffer;
  } catch { return new Response(null, { status: 400 }); }
}

/** Read the small native administration forms, even without Content-Length. */
export async function readAdminForm(request: Request, maximum = 2048): Promise<URLSearchParams | Response> {
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))
    return new Response(null, { status: 415 });
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  const decoder = new TextDecoder();
  let encoded = "", bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maximum) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      encoded += decoder.decode(value, { stream: true });
    }
    encoded += decoder.decode();
    return new URLSearchParams(encoded);
  } catch { return new Response(null, { status: 400 }); }
}
