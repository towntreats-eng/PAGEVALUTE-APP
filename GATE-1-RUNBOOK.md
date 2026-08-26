# Gate 1 runbook

Gate 1, from the brief:

> Umang installs on a store that is **not** the build store, adds one page and
> one section, opens both at mobile and desktop width. Screenshots uploaded as
> images. If any of the 10 looks generic, it does not ship.

Everything below has to happen on your screen. Nothing in this repo can pass
this gate for you — a passing lint proves the Liquid parses, not that a block
looks good.

---

## What is in the box

**6 app blocks**, in `extensions/pagevault-blocks/blocks/`:

| Block | What it is for |
|---|---|
| `pv-hero` | Page opener |
| `pv-benefits` | Ingredients / benefits grid |
| `pv-routine` | How to use, as numbered steps |
| `pv-trust-bar` | Delivery and payment assurances |
| `pv-social-proof` | Customer quotes |
| `pv-faq` | FAQ accordion |

**12 catalog items** — each block in two styles, `clean` and `bold`. That is the
whole point of the architecture: 12 items, 6 Liquid files, 22 KB of the 100 KB
budget. Fifty items later will still be well inside it.

Current budget, from `npm run budget`:

```
Total Liquid : 22785 B of 102400 B  (22.3%)
App blocks   : 6 of 30
```

---

## Step 1 — Deploy the extension

```
cd C:\Users\onwer\Desktop\PageVault-App
npm install
npm run deploy
```

This uploads the theme app extension and creates a new app version.

## Step 2 — Get the extension UUID

The "Add to store" deep link needs it. Find it in the Partner Dashboard under
the app's extension, or in `.shopify/` after the deploy. Then in Railway:

```
PAGEVAULT_EXTENSION_UUID = <the uuid>
```

Until this is set the catalog lists the items but shows no button — deliberately,
rather than handing you a link that goes nowhere.

## Step 3 — Seed and list the items

The seed writes the 12 items but marks none of them listed. That is not an
oversight: `isListed` is a human decision made after looking at the block.

Run the seed against the Railway database (Railway → your service → the
`DATABASE_URL`), then list them once you have checked them in step 5:

```sql
UPDATE "CatalogItem" SET "isListed" = true WHERE slug = 'editorial-hero';
```

## Step 4 — Install on a second store

Not `Peri beauty`. A block that only works on the store it was built against
has proved nothing. Create a second development store and install there.

## Step 5 — The actual check, per item

For each of the 12, in the theme editor:

1. Add the block to a product or page template.
2. Fill it with **real content** — real ingredient names, a real FAQ, a real
   customer quote. Lorem ipsum hides bad typography.
3. Look at it at **375px** and at **desktop** width.
4. Leave one field blank and confirm the block hides that element rather than
   leaving a gap.
5. Clear every field and confirm the block renders nothing at all on the
   storefront, and only shows the editor hint inside the theme editor.

Screenshot mobile and desktop for each.

**The bar:** if an item looks like something a merchant could have thrown
together in an afternoon, it does not get `isListed = true`. The brief is blunt
about this — "If any of the 10 looks generic, it does not ship." A thin catalog
of genuinely good blocks beats a full one of average blocks, because the
catalog is the front door to everything else.

## Step 6 — Check the theme editor deep link

From the app's Catalog page, click "Add to store" on one item. It should open
the theme editor with that block ready to place. If it opens the editor without
the block, the UUID in `PAGEVAULT_EXTENSION_UUID` is wrong.

---

## Before you call it done

```
npm run verify
```

Runs the unit tests, the Liquid lint, and the budget check. All three must pass.
None of them tells you whether the blocks look good — that is what the
screenshots are for.

---

## Known gaps in this phase, stated plainly

- **No page recipes yet.** The brief asks for 6 pages and 4 sections. This phase
  ships 12 sections. A "page" is a named, ordered set of blocks plus a guided
  placement flow, and it needs a schema change to model properly. It is the next
  increment, not something to fake by relabelling a section as a page.
- **No public demo store.** Phase 1 also calls for a live demo page per item.
  That needs a real store with real content on it.
- **The blocks have never been rendered.** They lint clean and the budget is
  measured, but no one has seen them on a storefront. That is exactly what this
  gate is for.
