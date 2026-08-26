# PageVault

A Shopify conversion suite with a ready-made page library as the front door.

The pages are the acquisition. The runtime is the product — merchants pay
monthly because the blocks on those pages *do things*: check pincode
serviceability, collect and show photo reviews, run a wishlist, fire
back-in-stock alerts, serve bundles, show real inventory urgency.

> **Phase 0.** Foundation only: OAuth, compliance webhooks, data model,
> entitlement engine, admin shell. The catalog arrives in Phase 1 and plan
> gating in Phase 2. `PHASE-0-REPORT.md` says exactly what is built, what is
> verified, and what is not.

---

## Start here

| Document | What it covers |
|---|---|
| **`PHASE-0-REPORT.md`** | Stack, versions, and four places the brief was out of date — two of which change the build |
| **`GATE-0-RUNBOOK.md`** | The exact steps to get this installed, deployed and proven on your own screen |
| **`docs/ARCHITECTURE.md`** | The three decisions that shape everything else |
| **`extensions/README.md`** | Theme app extension limits — read before adding any block |

---

## Stack

React Router 7 · `@shopify/shopify-app-react-router` · App Bridge + Polaris web
components · GraphQL Admin API `2026-07` · Prisma + PostgreSQL · Node 22 ·
Docker on Railway · Shopify App Pricing.

## Local development

```bash
npm install
cp .env.example .env          # fill in your keys
npm run config:link           # links to your app in the Partner Dashboard
npx prisma migrate dev
npm run seed
npm run dev
```

```bash
npm test          # 35 tests: redaction, entitlements, HMAC. No database needed.
npm run typecheck # needs `npx prisma generate` first
npm run lint
```

## Layout

```
app/
  lib/
    tiers.ts               Tier ladder, plan→tier map, dual-currency display
    features.ts            Feature keys and the FeatureFlag seed
    entitlements.ts        Pure resolution logic — no I/O, fully tested
    entitlements.server.ts Prisma + TTL cache in front of it
    privacy.ts             GDPR decisions — storage-agnostic, fully tested
    privacy.server.ts      Prisma implementation of PrivacyStore
    billing.server.ts      Shopify App Pricing plan page
    shop.server.ts         Shop lifecycle; the only writer of Shop.tier
    hmac.ts                Webhook and app-proxy signature verification
    cache.server.ts        TTL cache so storefront checks never block
  routes/
    app.*.tsx              Embedded admin: Home, Catalog, Plan, Privacy log
    webhooks.*.tsx         Compliance ×3, uninstall, scopes, subscriptions
    healthz.tsx            Railway health check
prisma/                    Schema, initial migration, entitlement seed
scripts/verify-webhooks.mjs  Gate 0 proof: signs real webhooks at a deployment
tests/                     Node's test runner, no external dependency
```

## Rules this codebase holds itself to

- GraphQL Admin API only. No REST call anywhere.
- Shopify billing only. No external payment processor.
- `themePublish` is never called, in any path.
- Tier gating goes through the `FeatureFlag` table. No hardcoded tier check.
- Every block has a defined unsubscribed render: layout intact, feature off, no
  error, no blank space, no our-branding. A lapsed subscription must never break
  a live storefront.
- Storefront feature checks read from cache and never block page render.
- No fabricated data in storefront output. Real merchant data, or the element is
  hidden. Never invented urgency, never a hardcoded rating.
- Polaris for all admin UI.
- Nothing is described as working that has not been observed working.
