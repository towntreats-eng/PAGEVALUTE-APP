# Phase 0 report

The brief (Part 7) asks for this before any code: what already exists, the exact
stack, and anything in the brief that is wrong, impossible, or has changed.
Everything below was checked against Shopify's current documentation on
25 August 2026, not assumed.

---

## 1. What already existed

Nothing. `Desktop\PageVault` was empty and `github.com/towntreats-eng/PageVault`
had no commits. This is a clean Phase 0 build, not a rewrite.

---

## 2. Stack and versions

| Layer | Choice | Version |
|---|---|---|
| App framework | React Router 7 (Shopify's current official template) | `react-router` ^7.18 |
| Shopify app package | `@shopify/shopify-app-react-router` | ^2.0.0 |
| Session storage | `@shopify/shopify-app-session-storage-prisma` | ^10.0.0 |
| Admin UI | App Bridge + **Polaris web components** | `@shopify/app-bridge-react` ^4.2 |
| Admin API | GraphQL only | `2026-07` |
| ORM / database | Prisma + PostgreSQL | `prisma` ^6.19 |
| Runtime | Node | 22 LTS |
| Host | Railway (Docker) | — |
| Billing | Shopify App Pricing | — |
| Storefront | Theme app extension (Phase 1) | — |

Why React Router and not Remix: Shopify's Remix template has been superseded by
`shopify-app-template-react-router`, which is what `shopify app init` scaffolds
now. The brief said "Remix or Node", so this is inside its intent, just current.

Why Prisma 6 and not 8: npm's `latest` tag on `prisma` currently points at
`8.0.0-rc.10`, a release candidate. `6.19` is what the official Shopify template
pins and what `@shopify/shopify-app-session-storage-prisma@10` declares as its
peer dependency.

Why API version `2026-07`: it is the newest **stable** version as of today.
`2026-10` exists in the enum but is a release candidate until 1 October 2026.

---

## 3. Where the brief is wrong or out of date

Four findings. The first two change what gets built.

### 3.1 The Billing API is now the legacy path — **changes Phase 2**

The brief makes "Shopify Billing API only … `appSubscriptionCreate`" a
non-negotiable constraint. Shopify's own documentation now says:

> "Shopify App Pricing is the default and recommended approach for all apps
> published on the Shopify App Store."
> "Shopify App Pricing is the default option when you submit a new public app
> for approval."

and files the Billing API under **"Manual Pricing (Legacy)"**, described as
"still supported for existing apps and outlier pricing models Shopify App
Pricing doesn't cover". Enrolment cut over in April 2026.

**What changed in this build.** Plans are defined in the Partner Dashboard
submission form; Shopify hosts the plan selection page and owns the charge,
trials, proration, upgrades and downgrades. The app's only jobs are to send the
merchant to that hosted page and to map the chosen plan handle to a tier. See
`app/lib/billing.server.ts`.

**The brief's underlying rule is untouched**: billing is Shopify's, and no
external payment processor appears anywhere in this codebase.

**One consequence to decide in Phase 2.** Order caps can no longer be bound to a
Billing API `cappedAmount`. Two options: enforce the cap in-app as a soft limit
with a contextual upgrade prompt (recommended — it matches the brief's
degradation policy and never surprises a merchant with a charge), or model
overage as a usage meter reported through the App Events API.

### 3.2 Theme app extension limits break the Phase 5 catalog plan — **changes Phase 1 and 5**

Enforced limits, from
[Configure theme app extensions](https://shopify.dev/docs/apps/build/online-store/theme-app-extensions/configuration):

- **30 app blocks** per theme app extension (raised from 25 on 3 February 2026)
- **100 KB of Liquid across every file in the extension** — enforced at deploy
- 10 MB total files; 100 locale files at 15 KB each
- CSS 100 KB and JS 10 KB (both suggested, not enforced)

Phase 5 asks for "~50 items" and Phase 1 for "10 blocks: 6 pages, 4 sections".
Fifty designs as fifty block files cannot deploy: 100 KB across at most 30 files
is about 3.4 KB per block including its `{% schema %}`, and a settings-rich
section spends most of that on schema alone.

**What changed in this build.** The catalog is modelled on two axes rather than
one — `CatalogItem.blockHandle` (the functional archetype, a real Liquid block)
and `CatalogItem.styleVariant` (the design, a CSS preset in `assets/`, which is
a separate budget). A catalog item is an (archetype, style) pair. Fifty items is
comfortable; fifty Liquid files is not. Full reasoning in
`extensions/README.md` and `docs/ARCHITECTURE.md`.

A 100 KB Liquid exception exists but only for custom distribution or Built for
Shopify status — neither is available at launch.

### 3.3 Polaris means web components now — cosmetic, but worth knowing

The brief says "Polaris for all admin UI", which is right. The current official
template does not depend on `@shopify/polaris` React at all; the admin is built
from Polaris web components delivered through App Bridge (`<s-page>`,
`<s-section>`, `<s-table>`, `<s-badge>`). This build follows the template.

### 3.4 The GraphQL-only rule is older than the brief thinks — no change

The brief dates it to April 2026. It is **April 1, 2025**: "Starting April 1,
2025, all new public apps must be built exclusively with the GraphQL Admin API."
The constraint stands exactly as written; it has simply been in force longer.
No REST call exists anywhere in this repo.

---

## 4. What the brief got right

Worth stating, because these were checked rather than assumed:

- All three compliance webhooks are mandatory for any App Store app, and are
  the most common first-submission failure. One detail the brief did not
  mention and that Shopify's reviewer does test: **an invalid HMAC must return
  401**, not 200 and not 500.
- $19 one-time App Store registration fee per Partner account. **0% revenue
  share on the first $1,000,000 USD lifetime** counting from 1 January 2025,
  then 15%. All billing carries a **2.9% processing fee**. (Developers above
  $20M/year lose the 0% band.)
- The app must never call `themePublish`. It does not, in any code path.
- Standard review runs 2–4 weeks; plan for longer.
- Protected customer data: reviews, wishlists and stock alerts put PageVault at
  **level 2** (name/email), which needs approval in the Partner Dashboard
  before Phase 4 ships. Worth starting that request early.

---

## 5. What Phase 0 delivers in this repo

| Phase 0 requirement | Status |
|---|---|
| Partner account, $19 registration, app created | **Yours to do** — needs your Partner login. Steps in `GATE-0-RUNBOOK.md`. |
| Clean OAuth install | Built (official template auth, unmodified). Needs a live app to observe. |
| Three GDPR privacy webhooks, incl. deletion of customer-linked data | Built, unit-tested, plus `scripts/verify-webhooks.mjs` to prove it against a running deployment. |
| App Bridge + Polaris embedded admin shell | Built: Home, Catalog, Plan, Privacy log. |
| Prisma schema + migrations for the Part 3.3 model | Built, with `PlanCatalog` and `PrivacyRequest` added. |
| HTTPS deployment, stable URL | Dockerfile + `railway.json` ready. **Deploy is yours** — needs your Railway account. |

---

## 6. Honest limits on what I could verify

I built this in a sandbox with no access to your Partner account, no Railway
account, and no reachable Postgres. Specifically:

- **`prisma generate`, `prisma migrate` and `prisma format` never ran here.**
  Prisma's engine binaries download from `binaries.prisma.sh`, which this
  sandbox cannot reach. The initial migration SQL in
  `prisma/migrations/20260825120000_init/` is hand-written to match the schema.
  It is checked by CI on your repo, and by step 4 of the runbook on your
  machine, before anything depends on it.
- **The app was never installed on a store.** No OAuth round trip, no webhook
  delivery from Shopify, no screenshot of the embedded admin. Every one of those
  is a Gate 0 step on your screen, and none of them is claimed here.
- **What did run**: the unit tests over the redaction logic, the entitlement
  resolver and the HMAC verification. Those results are real. They prove the
  decisions are right; they do not prove the deployment works.

Nothing in this repo is described as working that I have not seen work.
