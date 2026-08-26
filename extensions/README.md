# Theme app extension — read this before adding a block

The extension is generated in Phase 1 with `shopify app generate extension`.
This note exists because the platform limits here decide the shape of the whole
catalog, and getting them wrong is only discovered at deploy time.

## The enforced limits

| Limit | Value | Enforced? |
|---|---|---|
| App blocks in one theme app extension | **30** | Enforced (raised from 25 on 3 Feb 2026) |
| **Liquid across all files in the extension** | **100 KB** | **Enforced — deploy fails** |
| All files in the extension | 10 MB | Enforced |
| Locale files | 100 files, 15 KB each | Enforced |
| CSS referenced by the schema (compressed) | 100 KB | Suggested |
| JS referenced by the schema (compressed) | 10 KB | Suggested |

Source: [Configure theme app extensions](https://shopify.dev/docs/apps/build/online-store/theme-app-extensions/configuration).

An exception to the 100 KB Liquid limit can be requested, but only for apps
using custom distribution or holding Built for Shopify status. Neither applies
at launch, so plan as if 100 KB is fixed.

## What that means for a "library of 50 designs"

100 KB of Liquid across at most 30 block files is roughly **3.4 KB per block,
schema included**. A section with fifteen merchant-facing settings spends most
of that on its `{% schema %}` alone. Fifty distinct page designs as fifty block
files is not something to budget carefully for — it will not deploy.

So the catalog is built on a different axis:

- **A block is a functional archetype**, not a design. Hero, product features,
  testimonials, FAQ, trust bar, comparison table, bundle, sticky ATC, pincode
  checker, and so on. Aim for 18–24 blocks, leaving headroom under the cap of 30.
- **A design is a style variant of an archetype**, selected with one `style`
  setting on the block. The visual difference lives in CSS in `assets/`, which
  is a separate budget and does not count toward the 100 KB of Liquid.
- **A catalog item is an (archetype, style) pair** plus its copy defaults. Fifty
  catalog items is very reachable this way; fifty Liquid files is not.
- **A "page" is a named set of items** with a guided placement flow, not a
  single Liquid file.

`CatalogItem.blockHandle` and `CatalogItem.styleVariant` in the Prisma schema
encode exactly this pairing.

## Rules for every block added here

1. Token-driven. No hardcoded hex, no hardcoded font stacks — inherit the
   merchant's theme colour scheme and typography.
2. Mobile-first, verified at mobile width before the item is listed.
3. Real data only. Ratings, review counts, stock urgency, sold counts and
   "N people viewing" render from real merchant data or the element is hidden.
   Never a hardcoded number, never invented urgency.
4. Every block has a defined unsubscribed render: layout intact, dynamic
   feature off, no error, no blank space, no PageVault branding.
5. All CSS scoped to the block instance. Zero global leakage.
6. Feature checks read the cached entitlement payload. No blocking API call on
   the render path, ever.
7. Track the Liquid budget. `find extensions -name '*.liquid' | xargs wc -c`
   before every deploy.
