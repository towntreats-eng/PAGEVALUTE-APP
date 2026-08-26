/**
 * Shopify webhook and app-proxy signature verification.
 *
 * The webhook routes authenticate through @shopify/shopify-app-react-router,
 * which performs this check and returns 401 on failure. This module exists so
 * the same algorithm is available to the app proxy (which is signed
 * differently) and to scripts/verify-webhooks.mjs, which proves the 401
 * behaviour against a running deployment.
 */

import crypto from "node:crypto";

/** Webhook body signature: base64 HMAC-SHA256 of the raw request body. */
export function signWebhookBody(rawBody: string | Buffer, secret: string): string {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("base64");
}

export function verifyWebhookHmac(
  rawBody: string | Buffer,
  headerValue: string | null | undefined,
  secret: string,
): boolean {
  if (!headerValue) return false;
  const expected = signWebhookBody(rawBody, secret);
  return timingSafeEqualStrings(expected, headerValue);
}

/**
 * App proxy signature: hex HMAC-SHA256 over the sorted query string, with the
 * `signature` parameter removed and no separators between key=value pairs.
 */
export function verifyAppProxySignature(
  query: URLSearchParams,
  secret: string,
): boolean {
  const signature = query.get("signature");
  if (!signature) return false;

  const params = new URLSearchParams(query);
  params.delete("signature");

  const message = [...params.entries()]
    .map(([key, value]) => [key, value] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("");

  const expected = crypto.createHmac("sha256", secret).update(message).digest("hex");
  return timingSafeEqualStrings(expected, signature);
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
