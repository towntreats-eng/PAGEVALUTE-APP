#!/usr/bin/env node
/**
 * Container boot sequence.
 *
 * Replaces `prisma migrate deploy && npm run seed && npm start` chained with
 * &&, which fails silently: any step exiting non-zero kills the container
 * before the server ever listens, and the platform only reports "healthcheck
 * failed" with no cause.
 *
 * Rules here:
 *   - Say what is about to happen, and what happened, on every step.
 *   - Migrations are fatal. Booting against the wrong schema is worse than
 *     not booting.
 *   - Seeding is NOT fatal. A seed problem must never keep the app down.
 *   - The server is spawned last and forwards signals.
 */

import { spawn, spawnSync } from "node:child_process";

const line = "-".repeat(60);

function log(message) {
  console.log(`[boot] ${message}`);
}

function run(label, command, args, { fatal }) {
  log(`${label}...`);
  const result = spawnSync(command, args, { stdio: "inherit", env: process.env });

  if (result.error) {
    log(`${label} could not start: ${result.error.message}`);
    if (fatal) process.exit(1);
    return false;
  }
  if (result.status !== 0) {
    log(`${label} FAILED (exit ${result.status})`);
    if (fatal) {
      log("This is fatal - the app will not start. Fix the above and redeploy.");
      process.exit(1);
    }
    log("Continuing anyway - this step is not required for the app to serve.");
    return false;
  }

  log(`${label} OK`);
  return true;
}

console.log(line);
log("PageVault starting");

// Report configuration presence without ever printing a secret.
const required = ["DATABASE_URL", "SHOPIFY_API_KEY", "SHOPIFY_API_SECRET", "SHOPIFY_APP_URL"];
const missing = required.filter((key) => !process.env[key]);

for (const key of required) {
  log(`${key}: ${process.env[key] ? "set" : "MISSING"}`);
}
log(`PORT: ${process.env.PORT ?? "not set (will default to 3000)"}`);
log(`SCOPES: ${process.env.SCOPES ?? "not set"}`);
console.log(line);

if (missing.length > 0) {
  log(`Missing required variables: ${missing.join(", ")}`);
  log("Set them in your host's environment settings, then redeploy.");
  log("SHOPIFY_APP_URL must be this deployment's own public HTTPS URL.");
  process.exit(1);
}

run("Applying database migrations", "npx", ["prisma", "migrate", "deploy"], { fatal: true });

run("Seeding entitlement tables", "node", ["--experimental-strip-types", "prisma/seed.ts"], {
  fatal: false,
});

console.log(line);
log("Starting server");
console.log(line);

const server = spawn("npx", ["react-router-serve", "./build/server/index.js"], {
  stdio: "inherit",
  env: process.env,
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => server.kill(signal));
}

server.on("exit", (code, signal) => {
  if (signal) {
    log(`Server stopped by ${signal}`);
    process.exit(0);
  }
  log(`Server exited with code ${code}`);
  process.exit(code ?? 1);
});
