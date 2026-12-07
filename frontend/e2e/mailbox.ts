import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "@playwright/test";

/** An email written by the worker's local capture (EMAIL_CAPTURE_DIR): nothing is really sent. */
export type CapturedEmail = { headers: Record<string, string>; to: string; subject: string; text: string; html: string };
type Part = { headers: Record<string, string>; text: string; html: string };

function headersOf(head: string) {
  const headers: Record<string, string> = {};
  // Long headers are folded on several lines: they are joined first.
  for (const line of head.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon > 0) headers[line.slice(0, colon).trim().toLowerCase()] = decodeHeader(line.slice(colon + 1).trim());
  }
  return headers;
}

const hexBytes = (value: string) => value.replace(/=([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));

/** RFC 2047 words, used by Python for headers that are not plain ASCII. */
function decodeHeader(value: string) {
  return value.replace(/(=\?[^?]+\?[bq]\?[^?]*\?=)\s+(?==\?)/gi, "$1").replace(/=\?[^?]+\?([bq])\?([^?]*)\?=/gi,
    (_, kind: string, data: string) => (kind.toLowerCase() === "b" ? Buffer.from(data, "base64")
      : Buffer.from(hexBytes(data.replaceAll("_", " ")), "latin1")).toString("utf8"));
}

function decodeBody(headers: Record<string, string>, body: string) {
  const encoding = (headers["content-transfer-encoding"] ?? "7bit").toLowerCase();
  if (encoding === "base64") return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  if (encoding === "quoted-printable") return Buffer.from(hexBytes(body.replace(/=\r?\n/g, "")), "latin1").toString("utf8");
  return Buffer.from(body, "latin1").toString("utf8");
}

/** The raw message is read as latin1, so that each byte stays one character until it is decoded. */
function parsePart(raw: string): Part {
  const separator = /\r?\n\r?\n/.exec(raw);
  const head = separator ? raw.slice(0, separator.index) : raw;
  const body = separator ? raw.slice(separator.index + separator[0].length) : "";
  const headers = headersOf(head), type = (headers["content-type"] ?? "text/plain").toLowerCase();
  const boundary = /boundary="?([^";\s]+)"?/i.exec(headers["content-type"] ?? "")?.[1];
  if (boundary) {
    const parts = body.split(`--${boundary}`).slice(1).filter(part => !part.startsWith("--"))
      .map(part => parsePart(part.replace(/^\r?\n/, "")));
    return { headers, text: parts.map(part => part.text).join(""), html: parts.map(part => part.html).join("") };
  }
  const content = decodeBody(headers, body);
  return { headers, text: type.startsWith("text/plain") ? content : "", html: type.startsWith("text/html") ? content : "" };
}

/** Null while the worker is still writing the file. */
function read(path: string): CapturedEmail | null {
  const raw = readFileSync(path).toString("latin1");
  const { headers, text, html } = parsePart(raw);
  const boundary = /boundary="?([^";\s]+)"?/i.exec(headers["content-type"] ?? "")?.[1];
  if (!headers.to || (boundary && !raw.includes(`--${boundary}--`))) return null;
  return { headers, to: headers.to.toLowerCase(), subject: decodeHeader(headers.subject ?? ""), text, html };
}

/** Waits for the newest captured email to an address that matches the condition. */
export async function waitForEmail(to: string, matches: (email: CapturedEmail) => boolean = () => true, timeout = 60_000) {
  const directory = process.env.MAIL_CAPTURE_DIR;
  if (!directory) throw new Error("MAIL_CAPTURE_DIR is required: run the tests through scripts/test-admin.ps1");
  let found: CapturedEmail | undefined;
  await expect.poll(() => {
    found = readdirSync(directory).filter(name => name.endsWith(".eml")).sort().reverse()
      .map(name => read(join(directory, name))).find(email => !!email && email.to === to.toLowerCase() && matches(email)) ?? undefined;
    return !!found;
  }, { message: `captured email to ${to}`, timeout, intervals: [500, 1000, 2000] }).toBe(true);
  return found!;
}

/** The path and query of the first link of the text version that goes to a newsletter page. */
export function newsletterLink(email: CapturedEmail, page: string) {
  const link = new RegExp(`https?://[^\\s<>"]+/newsletter/${page}\\?token=[A-Za-z0-9_-]+`).exec(email.text)?.[0];
  if (!link) throw new Error(`No ${page} link in the captured email`);
  const url = new URL(link);
  return `${url.pathname}${url.search}`;
}
