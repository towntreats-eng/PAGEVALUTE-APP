/**
 * Proves the signature checks behave the way Shopify's reviewer tests them.
 *
 * Shopify's requirement: "If a mandatory compliance webhook sends a request
 * with an invalid Shopify HMAC header, then the app must return a 401
 * Unauthorized HTTP status." The webhook routes delegate that check to
 * @shopify/shopify-app-react-router; these tests pin the algorithm the rest of
 * the app (app proxy, verification script) relies on.
 */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";

import {
  signWebhookBody,
  verifyAppProxySignature,
  verifyWebhookHmac,
  timingSafeEqualStrings,
} from "../app/lib/hmac.ts";

const SECRET = "shpss_test_secret_value";

describe("webhook HMAC", () => {
  const body = JSON.stringify({
    shop_domain: "demo.myshopify.com",
    customer: { id: 1001, email: "priya@example.com" },
  });

  it("accepts a correctly signed body", () => {
    const signature = signWebhookBody(body, SECRET);
    assert.equal(verifyWebhookHmac(body, signature, SECRET), true);
  });

  it("rejects a tampered body", () => {
    const signature = signWebhookBody(body, SECRET);
    const tampered = body.replace("1001", "2002");
    assert.equal(verifyWebhookHmac(tampered, signature, SECRET), false);
  });

  it("rejects a signature made with the wrong secret", () => {
    const signature = signWebhookBody(body, "not-the-secret");
    assert.equal(verifyWebhookHmac(body, signature, SECRET), false);
  });

  it("rejects a missing header", () => {
    assert.equal(verifyWebhookHmac(body, null, SECRET), false);
    assert.equal(verifyWebhookHmac(body, undefined, SECRET), false);
    assert.equal(verifyWebhookHmac(body, "", SECRET), false);
  });

  it("rejects a signature of the wrong length without throwing", () => {
    assert.equal(verifyWebhookHmac(body, "abc", SECRET), false);
  });
});

describe("app proxy signature", () => {
  function sign(params: Record<string, string>): URLSearchParams {
    const query = new URLSearchParams(params);
    const message = Object.entries(params)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, value]) => `${key}=${value}`)
      .join("");
    query.set(
      "signature",
      crypto.createHmac("sha256", SECRET).update(message).digest("hex"),
    );
    return query;
  }

  it("accepts a correctly signed proxy request", () => {
    const query = sign({
      shop: "demo.myshopify.com",
      path_prefix: "/apps/pagevault",
      timestamp: "1755000000",
    });
    assert.equal(verifyAppProxySignature(query, SECRET), true);
  });

  it("rejects a request whose parameters were altered after signing", () => {
    const query = sign({
      shop: "demo.myshopify.com",
      path_prefix: "/apps/pagevault",
      timestamp: "1755000000",
    });
    query.set("shop", "attacker.myshopify.com");
    assert.equal(verifyAppProxySignature(query, SECRET), false);
  });

  it("rejects a request with no signature at all", () => {
    const query = new URLSearchParams({ shop: "demo.myshopify.com" });
    assert.equal(verifyAppProxySignature(query, SECRET), false);
  });
});

describe("timingSafeEqualStrings", () => {
  it("compares equal strings as equal and different lengths as unequal", () => {
    assert.equal(timingSafeEqualStrings("abcdef", "abcdef"), true);
    assert.equal(timingSafeEqualStrings("abcdef", "abcdeg"), false);
    assert.equal(timingSafeEqualStrings("abc", "abcdef"), false);
  });
});
