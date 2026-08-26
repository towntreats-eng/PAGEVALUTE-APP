#!/usr/bin/env node
/**
 * Lints the theme app extension's Liquid.
 *
 * Worth knowing: this catches syntax and schema errors before `shopify app
 * deploy` does, but it cannot tell you whether a block *looks* right. Rendering
 * at mobile and desktop, subscribed and unsubscribed, is still a human check —
 * that is Gate 1.
 */

import { themeCheckRun } from "@shopify/theme-check-node";
import { resolve } from "node:path";

const root = resolve(process.argv[2] ?? "extensions/pagevault-blocks");
const { offenses } = await themeCheckRun(root);

if (offenses.length === 0) {
  console.log(`theme-check: 0 offenses in ${root}`);
  process.exit(0);
}

const severity = { 0: "ERROR", 1: "WARNING", 2: "INFO" };
let errors = 0;

for (const offence of offenses) {
  if (offence.severity === 0) errors += 1;
  const file = (offence.uri || "").split("/").pop();
  const line = (offence.start?.line ?? 0) + 1;
  console.log(`${severity[offence.severity] ?? offence.severity}  ${file}:${line}  [${offence.check}] ${offence.message}`);
}

console.log(`\n${offenses.length} offences, ${errors} errors`);
process.exit(errors > 0 ? 1 : 0);
