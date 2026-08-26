# Architecture

The three decisions that shape everything else, and why they are what they are.

---

## 1. Entitlements are data, and they are cached

**The rule:** a block never asks "is this shop on Growth?". It asks "is
`reviews.photo` enabled for this shop?" and the `FeatureFlag` table answers.

```
FeatureFlag(tier, featureKey, enabled, limitValue)
        │
        ├── read once, cached for 5 minutes  ── app/lib/entitlements.server.ts
        │
Shop(tier) + Subscription(status)
        │
        ▼
resolveEntitlements()  ── pure, app/lib/entitlements.ts
        │
        ├── admin path       → getEntitlements(shop)        (DB read is fine here)
        └── storefront path  → getStorefrontEntitlements()  (cache only, never blocks)
```

Two properties fall out of this:

- **Changing what a tier includes is a data change, not a deploy.** Moving
  wishlist from Growth down to Starter is one UPDATE, then a cache bust.
- **A storefront render never waits on Postgres.** `getStorefrontEntitlements`
  reads the TTL cache and, on any failure at all, returns the unsubscribed
  payload rather than throwing. A billing outage cannot take a merchant's
  product page down.

`requiredTierFor(featureKey)` reads the same table backwards to answer "what
would unlock this?" — which is what makes the upgrade prompt specific instead of
a generic banner.

### Graceful degradation is a code path, not an afterthought

`resolveEntitlements` collapses to `FREE` when the subscription is anything
other than `ACTIVE` — cancelled, frozen, expired, missing, or a tier string it
does not recognise. It never throws. Every block's unsubscribed render is
therefore a normal render with fewer features, not an error branch.

The product reason: a merchant whose storefront breaks does not quietly
resubscribe. They leave a one-star review, and reviews are the whole moat.

---

## 2. The catalog has two axes, because Liquid has a hard 100 KB ceiling

A theme app extension may contain **30 app blocks** and **100 KB of Liquid
across every file in it, enforced at deploy**. That is roughly 3.4 KB per block
including its `{% schema %}` — less than one settings-rich section.

So a catalog item is not a Liquid file. It is a pair:

```
CatalogItem
  ├── blockHandle   → the functional archetype   (a real Liquid app block)
  └── styleVariant  → the design                 (a CSS preset in assets/)
```

- **Archetypes** are what the block *does*: hero, product features, testimonials,
  FAQ, trust bar, comparison table, bundle, sticky ATC, pincode checker. Target
  18–24 of them, leaving headroom under the cap of 30.
- **Styles** are what it *looks like*. The variation lives in CSS, which has its
  own budget and does not count against the Liquid limit.
- **A "page"** is a named set of items with a guided placement flow, not one file.

Fifty catalog items is comfortable on this model. Fifty Liquid files is not a
tight fit — it is a failed deploy. Full numbers in `extensions/README.md`.

---

## 3. Shopify owns billing end to end

```
Merchant clicks "View plans"
        │
        ▼
admin.shopify.com/store/{store}/charges/{app}/pricing_plans   ← Shopify hosts this
        │
        ▼
Shopify charges, prorates, handles trials and cancellation
        │
        ▼
app_subscriptions/update webhook  →  applyTier()  →  Shop.tier
                                                     └── cache invalidated
```

The app has no pricing page, no charge creation, no external processor. Plans
are defined in the Partner Dashboard submission form (Shopify App Pricing);
`PLAN_HANDLE_TO_TIER` in `app/lib/tiers.ts` is the entire mapping from what
Shopify charged for to what the app unlocks.

`applyTier` in `app/lib/shop.server.ts` is the **only** writer of `Shop.tier`.
Nothing else in the codebase may set it.

---

## Data flow at install

```
OAuth  →  app/routes/app.tsx loader  →  syncShop()
                                          ├── GraphQL: shop context (name, currency, country)
                                          ├── upsert Shop
                                          └── invalidate entitlement cache
```

`syncShop` runs on every authenticated entry, not only at install, so a
reinstall or a scope change repairs the row instead of leaving a stale one.

---

## Privacy

`app/lib/privacy.ts` holds the decisions and is storage-agnostic;
`app/lib/privacy.server.ts` is the Prisma implementation. The split exists so
the redaction logic can be tested directly — `tests/privacy.test.ts` runs it
against an in-memory store and asserts what survives and what does not.

Policy, applied everywhere:

| Model | On `customers/redact` | Why |
|---|---|---|
| `WishlistItem` | hard delete | Pure customer data, no merchant value |
| `StockAlert` | hard delete | Contains an email address by definition |
| `Review` | anonymise | Rating survives; customerId, author, email, body and photos are erased |

Reviews are anonymised rather than deleted so the merchant's star rating stays
honest. Deleting the row would silently change their score, and the brief
forbids fabricated ratings — that cuts both ways.

`PrivacyRequest` deliberately has **no foreign key to `Shop`**: it must survive
`shop/redact`, which deletes the Shop row and everything cascading off it. It
stores counts, never personal data, and is surfaced in the admin at
`/app/privacy` so the effect can be seen rather than asserted.

---

## Constraints enforced in this codebase

| Constraint | Where it is enforced |
|---|---|
| GraphQL Admin API only, never REST | No REST call exists. `syncShop` is the only Admin API caller so far. |
| Shopify billing only, no external processor | `app/lib/billing.server.ts` redirects to Shopify's hosted page. |
| Never call `themePublish` | Not present in any path. |
| Tier gating through `FeatureFlag`, never hardcoded | `app/lib/entitlements.ts` reads flag rows; no tier literal appears in a gate. |
| Every block has a defined unsubscribed render | `unsubscribedEntitlements()` + the rule in `extensions/README.md`. |
| Storefront checks never block on an API call | `getStorefrontEntitlements()` is cache-only with a safe fallback. |
| No fabricated data in storefront output | Catalog rule 3 in `extensions/README.md`. |
| Polaris for all admin UI | Polaris web components via App Bridge, in every `app/routes/app.*` route. |
