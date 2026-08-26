# PageVault — what actually has to get built

Everything the app needs, in build order, with the platform corrections from
`PHASE-0-REPORT.md` already applied. Items marked **infra** are running systems
with a monthly cost, not just code — those are what a subscription is actually
paying for.

Legend: ✅ done · 🔜 next · ⬜ not started

---

## Phase 0 — Foundation ✅ done

| Item | Notes |
|---|---|
| ✅ OAuth install/uninstall | Official React Router template, unmodified |
| ✅ `customers/data_request` | Assembles everything held about one customer |
| ✅ `customers/redact` | Really erases: wishlist + alerts deleted, reviews anonymised |
| ✅ `shop/redact` | Purges every row for the shop |
| ✅ Privacy audit log | `PrivacyRequest` table + admin page showing what was erased |
| ✅ Prisma schema + migration | 14 models, Part 3.3 plus `PlanCatalog` and `PrivacyRequest` |
| ✅ Entitlement engine | `FeatureFlag`-driven, zero hardcoded tier checks |
| ✅ Entitlement cache | Storefront checks never block on a DB call |
| ✅ Event log | Including `feature_blocked` |
| ✅ Admin shell | Home, Catalog, Plan, Privacy log (Polaris web components) |
| ✅ Health check + CI + Dockerfile + Railway config | |
| ✅ 35 tests | Redaction, entitlements, HMAC |

**Still yours to do for Gate 0:** Partner account + $19, create the app,
Railway deploy, run `scripts/verify-webhooks.mjs`. See `GATE-0-RUNBOOK.md`.

---

## Phase 1 — Catalog v1 🔜

The front door. Ten items that have to look better than anything a merchant
would build themselves, or nothing after this matters.

| Item | Notes |
|---|---|
| ⬜ Theme app extension scaffold | `shopify app generate extension` |
| ⬜ ~10 app blocks (archetypes) | Hero, product features, testimonials, FAQ, trust bar, comparison, gallery, CTA band, spec table, social proof strip |
| ⬜ Style variants (CSS presets) | The "designs" live here, not in Liquid — see `extensions/README.md` |
| ⬜ Liquid budget tracking | Hard cap: 30 blocks, **100 KB Liquid total, enforced** |
| ⬜ Catalog browse UI | Filters by niche, style, funnel stage, India features |
| ⬜ Live demo per item | Real preview, not a screenshot |
| ⬜ "Add to store" deep link | Opens theme editor with the block ready to place |
| ⬜ **infra** Public demo store | A real Shopify store with a demo page per item |
| ⬜ Render verification per item | Mobile + desktop × subscribed + unsubscribed, before it gets listed |

**Open decision:** which 6 pages and 4 sections. (Part 8, item 4.)

---

## Phase 2 — Plans, gating, degradation ⬜

| Item | Notes |
|---|---|
| ⬜ 5 plans in Partner Dashboard | Shopify App Pricing. Max 8 public plans — 5 tiers fits |
| ⬜ Plan selection redirect | To Shopify's hosted page, `target: "_top"` |
| ⬜ Welcome link handling | `/welcome?plan_handle=…` after approval |
| ⬜ Active Subscription API sync | Partner API, confirms what Shopify actually charged |
| ⬜ `app_subscriptions/update` live test | Route is written; needs a real subscription to prove |
| ⬜ Order-count tracking | Needs `read_orders` scope + `orders/create` webhook |
| ⬜ Billing-period reset | Roll `orderCountThisPeriod` on each cycle |
| ⬜ Cap states | approaching (90%) → exceeded, with merchant-facing messaging |
| ⬜ `feature_blocked` upgrade prompt | Contextual: names the exact feature and tier, not a generic banner |
| ⬜ **Graceful degradation on every block** | Layout intact, feature off, no error, no blank space, no our branding |
| ⬜ Lifecycle edge cases | Upgrade, downgrade, cancel, reinstall-after-cancel without double-charging |

**Open decision:** are 100 / 500 / 2,000 the right caps for Indian D2C? (Part 8, item 2.)

---

## Phase 3 — India essentials pack (Starter tier) ⬜

The differentiator. Vitals does not have this.

| Item | Notes |
|---|---|
| ⬜ COD badge block | |
| ⬜ **infra** Pincode serviceability dataset | Courier data, versioned, refreshed on a schedule. This is a maintained dataset, not a one-time import — the real ongoing work of this phase |
| ⬜ Pincode checker block | |
| ⬜ App Proxy endpoint | Signed, cached, **under 300ms**, never blocking page render |
| ⬜ WhatsApp CTA block | |
| ⬜ UPI trust marks | |
| ⬜ GST note | |
| ⬜ Bilingual copy support | Locale files in the extension (100 files, 15 KB each) |
| ⬜ Basic star ratings | |

---

## Phase 4 — Growth pack (the tier that pays) ⬜

Biggest phase by far. These are five separate products, not five blocks.

**Photo reviews**

| Item | Notes |
|---|---|
| ⬜ Storefront submission form | Via App Proxy |
| ⬜ **infra** Object storage for photos | S3-compatible bucket + CDN |
| ⬜ Image processing | Resize, strip EXIF, format conversion |
| ⬜ Moderation queue in admin | pending → published / rejected |
| ⬜ Review display block | Real data only — no review, no element |
| ⬜ **infra** Review-request email pipeline | Queue + scheduler + templates |
| ⬜ **infra** Sending domain + deliverability | SPF, DKIM, DMARC, warm-up |

**Wishlist**

| Item | Notes |
|---|---|
| ⬜ Storefront wishlist block | Customer-account linked |
| ⬜ Wishlist page | |
| ⬜ Admin view | What's being saved and not bought |

**Back-in-stock alerts**

| Item | Notes |
|---|---|
| ⬜ Subscribe UI on sold-out variants | |
| ⬜ **infra** Inventory watcher | `inventory_levels/update` webhook |
| ⬜ **infra** Notification sending | Email, optionally SMS — per-message cost |
| ⬜ Send-once guarantee | `notifiedAt`, no duplicate blasts |

**Bundles + sticky ATC**

| Item | Notes |
|---|---|
| ⬜ Bundle/upsell block | |
| ⬜ Sticky add-to-cart | |
| ⬜ Real inventory urgency | Actual stock levels or hidden. Never a fake number |

**Compliance**

| Item | Notes |
|---|---|
| ⬜ Protected customer data **level 2** approval | Needed for name/email. Apply early — Shopify takes time |
| ⬜ Every Growth feature degrades cleanly | Prove each one downgrading to Starter |

---

## Phase 5 — Scale to 50 and submit ⬜

| Item | Notes |
|---|---|
| ⬜ Catalog to ~50 items | Archetype × style pairs |
| ⬜ Theme architecture detection | OS 2.0 vs Horizon; incompatible items show "coming soon", never install broken |
| ⬜ Listing copy | Tagline (70 char), value prop (500 char), 3–8 features, how-it-works, pricing |
| ⬜ Pricing clarity | Each tier's price, its order limit, what happens when exceeded. Shopify rejects vague pricing |
| ⬜ 4–7 screenshots | Real merchant data only |
| ⬜ Demo screencast | Onboarding + every claimed feature |
| ⬜ Comped Pro reviewer account | Must stay valid through the whole review |
| ⬜ Privacy policy page | |
| ⬜ **Trim access scopes** | All scopes are requested up front for development. Before submitting, cut anything no shipped feature uses — data minimisation is a review criterion |
| ⬜ Pre-submission audit | Against `PHASE-0-REPORT.md` §4 |
| ⬜ Submit | Plan for a month, not two weeks |

---

## Phase 6 — Post-launch ⬜

| Item | Notes |
|---|---|
| ⬜ A/B testing on page variants | Scale tier |
| ⬜ Per-block conversion analytics | Scale tier |
| ⬜ Protected scope exemption | Apply with a live App Store URL; build "Export to theme" if granted |
| ⬜ In-app review prompt | After a *successful first install*, never day one |
| ⬜ India-intent SEO articles | "How to add a COD badge to Shopify", "Add a pincode delivery checker" — near-zero competition |
| ⬜ Act on `feature_blocked` | Build what merchants are actually hitting the wall on |

---

## Cross-cutting infrastructure

Easy to forget while reading a phase list, and all of it is recurring cost:

| System | Needed by | Why |
|---|---|---|
| Postgres | Phase 0 | Already configured on Railway |
| **Redis** | Phase 2 | Entitlement cache is in-process today; multi-instance needs shared cache |
| **Object storage + CDN** | Phase 4 | Review photos |
| **Job queue + scheduler** | Phase 3–4 | Review emails, stock alerts, pincode dataset refresh |
| **Transactional email** | Phase 4 | Sending domain, templates, deliverability |
| **SMS** (optional) | Phase 4 | Stock alerts, per-message cost |
| **Error tracking + uptime** | Phase 2 | A silent failure on a live storefront is the worst outcome |
| **Support channel** | Phase 5 | The incumbent gets praised for support more than for designs. Permanent cost |

---

## Rules that apply to every single item above

1. GraphQL Admin API only. Never REST.
2. Shopify billing only. Never Stripe, never an external payment form.
3. The app never calls `themePublish`. Not in any code path.
4. Tier gating goes through `FeatureFlag`. Never hardcoded in a block.
5. Every block has a defined unsubscribed render. A lapsed subscription must
   never break a live storefront.
6. Storefront feature checks read from cache. Never a blocking API call.
7. No fabricated data. Real merchant data or the element is hidden.
8. Polaris for all admin UI.
9. Built ≠ listed. An item enters the catalog only after it renders correctly
   at mobile and desktop, subscribed and unsubscribed.
10. Do not pass a GATE without confirming it on your own screen.
