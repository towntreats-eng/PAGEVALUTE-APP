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
 *   - The server is exec'd last so it owns PID 1 signals.
 */

import { spawn, spawnSync } from "node:child_process";
import net from "node:net";

const line = "─".repeat(60);

function log(message) {
  console.log(`[boot] ${message}`);
}

/**
 * Wait for the database to accept TCP connections.
 *
 * Two reasons this exists:
 *   1. Railway's private network is not always up the instant the container
 *      starts, so the first migration attempt can lose a race it would win a
 *      second later.
 *   2. It prints the host it is actually dialling. A DATABASE_URL pointing at
 *      the wrong service is invisible in a P1001 until you read the hostname.
 */
async function waitForDatabase() {
  let host;
  let port;
  try {
    const url = new URL(process.env.DATABASE_URL);
    host = url.hostname;
    port = Number(url.port || 5432);
  } catch {
    log("DATABASE_URL is not a valid URL. Expected postgresql://user:pass@host:5432/dbname");
    process.exit(1);
  }

  log(`Database host: ${host}:${port}`);

  const attempts = 12;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (await canConnect(host, port)) {
      log(`Database reachable (attempt ${attempt})`);
      return;
    }
    if (attempt === attempts) break;
    log(`Database not reachable yet (attempt ${attempt}/${attempts}), retrying in 5s`);
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }

  log(`Could not reach ${host}:${port} after ${attempts} attempts.`);
  log("Check that DATABASE_URL points at your database service, not at this app.");
  log("On Railway, use Variables > Add a Reference and pick the Postgres service's");
  log("DATABASE_URL rather than typing a host by hand.");
  process.exit(1);
}

function canConnect(host, port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(4000);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
    socket.connect(port, host);
  });
}

function run(label, command, args, { fatal }) {
  log(`${label}…`);
  const result = spawnSync(command, args, { stdio: "inherit", env: process.env });

  if (result.error) {
    log(`${label} could not start: ${result.error.message}`);
    if (fatal) process.exit(1);
    return false;
  }
  if (result.status !== 0) {
    log(`${label} FAILED (exit ${result.status})`);
    if (fatal) {
      log("This is fatal — the app will not start. Fix the above and redeploy.");
      process.exit(1);
    }
    log("Continuing anyway — this step is not required for the app to serve.");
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

await waitForDatabase();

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
