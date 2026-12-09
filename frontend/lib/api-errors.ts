export type ApiFieldError = { field: string; code: string };
export type ApiErrorDetail = { code?: string; fields?: ApiFieldError[] };

/** Decode only the documented error fields; malformed gateway responses retain their HTTP status. */
export async function apiErrorDetail(response: Response, maxFields = 50): Promise<ApiErrorDetail> {
  try {
    const body: unknown = await response.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return {};
    const data = body as { code?: unknown; fields?: unknown };
    const fields = Array.isArray(data.fields) ? data.fields.filter((item): item is ApiFieldError =>
      item !== null && typeof item === "object" && typeof item.field === "string" && typeof item.code === "string",
    ).map(({ field, code }) => ({ field, code })).slice(0, maxFields) : [];
    return { code: typeof data.code === "string" ? data.code : undefined, fields };
  } catch { return {}; }
}
