#!/usr/bin/env node
/**
 * Gate 0 proof script.
 *
 * Sends real, correctly-signed compliance webhooks at a running PageVault
 * deployment, then sends deliberately tampered ones, and prints what came back.
 * This is the difference between "the webhooks are implemented" and "I watched
 * the webhooks work".
 *
 * Usage:
 *   SHOPIFY_API_SECRET=shpss_xxx \
 *   APP_URL=https://pagevault-production.up.railway.app \
 *   SHOP=your-dev-store.myshopify.com \
 *   node scripts/verify-webhooks.mjs
 *
 * Expected result: every VALID row is 2xx and every TAMPERED row is 401.
 * Anything else is a failed app review waiting to happen.
 */

import crypto from "node:crypto";

const secret = process.env.SHOPIFY_API_SECRET;
const appUrl = (process.env.APP_URL ?? "").replace(/\/$/, "");
const shop = process.env.SHOP ?? "example-dev-store.myshopify.com";
const apiVersion = process.env.WEBHOOK_API_VERSION ?? "2026-07";

if (!secret || !appUrl) {
  console.error("Set SHOPIFY_API_SECRET and APP_URL. See the header of this file.");
  process.exit(1);
}

const cases = [
  {
    topic: "customers/data_request",
    path: "/webhooks/customers/data_request",
    body: {
      shop_id: 954889,
      shop_domain: shop,
      orders_requested: [],
      customer: { id: 191167, email: "gate0-check@example.com" },
      data_request: { id: 9999 },
    },
  },
  {
    topic: "customers/redact",
    path: "/webhooks/customers/redact",
    body: {
      shop_id: 954889,
      shop_domain: shop,
      customer: { id: 191167, email: "gate0-check@example.com" },
      orders_to_redact: [],
    },
  },
  {
    topic: "shop/redact",
    path: "/webhooks/shop/redact",
    // Deliberately a throwaway domain: shop/redact purges everything for the
    // shop it names, and you do not want that pointed at your real dev store.
    body: { shop_id: 954889, shop_domain: "gate0-throwaway.myshopify.com" },
  },
];

function sign(raw) {
  return crypto.createHmac("sha256", secret).update(raw, "utf8").digest("base64");
}

async function send(testCase, { tamper }) {
  const raw = JSON.stringify(testCase.body);
  const hmac = tamper ? sign(raw + " ") : sign(raw);

  const response = await fetch(`${appUrl}${testCase.path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Topic": testCase.topic,
      "X-Shopify-Hmac-Sha256": hmac,
      "X-Shopify-Shop-Domain": testCase.body.shop_domain,
      "X-Shopify-API-Version": apiVersion,
      "X-Shopify-Webhook-Id": crypto.randomUUID(),
    },
    body: raw,
  });

  return response.status;
}

const rows = [];
let failures = 0;

for (const testCase of cases) {
  const validStatus = await send(testCase, { tamper: false });
  const validOk = validStatus >= 200 && validStatus < 300;
  if (!validOk) failures += 1;
  rows.push({
    topic: testCase.topic,
    signature: "VALID",
    status: validStatus,
    expected: "2xx",
    result: validOk ? "PASS" : "FAIL",
  });

  const tamperedStatus = await send(testCase, { tamper: true });
  const tamperedOk = tamperedStatus === 401;
  if (!tamperedOk) failures += 1;
  rows.push({
    topic: testCase.topic,
    signature: "TAMPERED",
    status: tamperedStatus,
    expected: "401",
    result: tamperedOk ? "PASS" : "FAIL",
  });
}

console.log(`\nPageVault compliance webhook check — ${appUrl}\n`);
console.table(rows);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed. Do not submit for review yet.\n`);
  process.exit(1);
}

console.log("\nAll checks passed. Open the app's Privacy log page to see what was erased.\n");
