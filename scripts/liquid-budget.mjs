#!/usr/bin/env node
/**
 * Theme app extensions have an ENFORCED 100 KB limit on Liquid across every
 * file in the extension, and an enforced maximum of 30 app blocks. Exceeding
 * either makes `shopify app deploy` fail — after you have written the code.
 *
 * Run this before every deploy. It is cheaper to be told here.
 * Source: https://shopify.dev/docs/apps/build/online-store/theme-app-extensions/configuration
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = "extensions";
const LIQUID_LIMIT = 100 * 1024;
const BLOCK_LIMIT = 30;
const LOCALE_FILE_LIMIT = 15 * 1024;

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else out.push(path);
  }
  return out;
}

let files;
try {
  files = walk(ROOT);
} catch {
  console.log("No extensions directory yet — nothing to measure.");
  process.exit(0);
}

const liquid = files.filter((f) => f.endsWith(".liquid"));
const blocks = liquid.filter((f) => f.includes(`${join("blocks")}${"/"}`) || f.includes("/blocks/"));
const locales = files.filter((f) => f.includes("/locales/") && f.endsWith(".json"));

const sizes = liquid
  .map((file) => ({ file, bytes: statSync(file).size }))
  .sort((a, b) => b.bytes - a.bytes);

const totalLiquid = sizes.reduce((sum, entry) => sum + entry.bytes, 0);

console.log("\nLiquid files\n");
for (const { file, bytes } of sizes) {
  console.log(`  ${String(bytes).padStart(6)} B  ${file.replace(`${ROOT}/`, "")}`);
}

const pct = ((totalLiquid / LIQUID_LIMIT) * 100).toFixed(1);
console.log(`\n  Total Liquid : ${totalLiquid} B of ${LIQUID_LIMIT} B  (${pct}%)`);
console.log(`  App blocks   : ${blocks.length} of ${BLOCK_LIMIT}`);
console.log(`  Headroom     : ${LIQUID_LIMIT - totalLiquid} B, ${BLOCK_LIMIT - blocks.length} more blocks\n`);

let failed = false;

if (totalLiquid > LIQUID_LIMIT) {
  console.error(`FAIL: Liquid is ${totalLiquid - LIQUID_LIMIT} B over the enforced limit.`);
  failed = true;
}
if (blocks.length > BLOCK_LIMIT) {
  console.error(`FAIL: ${blocks.length} app blocks exceeds the enforced limit of ${BLOCK_LIMIT}.`);
  failed = true;
}
for (const file of locales) {
  const bytes = statSync(file).size;
  if (bytes > LOCALE_FILE_LIMIT) {
    console.error(`FAIL: ${file} is ${bytes} B, over the ${LOCALE_FILE_LIMIT} B per-locale limit.`);
    failed = true;
  }
}

process.exit(failed ? 1 : 0);
