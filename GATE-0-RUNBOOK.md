# Gate 0 runbook

Everything below has to happen on your machine and in your accounts. I have no
Partner login, no Railway account and no dev store, so none of it could be done
or observed from here.

**Gate 0 passes when you have, on your own screen:** a clean install on a fresh
development store, an admin with no errors, and the three compliance webhooks
firing and provably erasing data.

---

## Step 1 — Partner account and app (~15 min)

1. Sign in at [partners.shopify.com](https://partners.shopify.com).
2. Pay the **one-time $19 App Store registration fee** for the Partner account.
   Skipping it drops revenue share from 15% to 20% — it is the highest-return
   $19 in this project.
3. **Apps → Create app → Create app manually.** Name it. `PageVault` is a
   placeholder and almost certainly taken; check the App Store first.
   Whatever you choose, update `name` and `handle` in `shopify.app.toml` and
   `SHOPIFY_APP_HANDLE` in your env — the handle is used to build the URL of
   Shopify's hosted plan page.
4. **Stores → Add store → Development store.** Make it fresh and separate from
   any store you build on, because Gate 1 requires installing on a store that is
   not the build store.

## Step 2 — Local setup (~10 min)

```bash
git clone https://github.com/towntreats-eng/PageVault.git
cd PageVault
npm install
cp .env.example .env
```

Fill in `.env`: `SHOPIFY_API_KEY` and `SHOPIFY_API_SECRET` from the app's
overview page, and a `DATABASE_URL` for a local Postgres.

No local Postgres? Fastest route is to create the Railway database in Step 5
first and paste its public connection string here.

## Step 3 — Link the app

```bash
npm run config:link
```

Pick the app you created. This writes `client_id` into `shopify.app.toml`.
**Commit that change** — it is meant to be in the repo.

## Step 4 — Database (~5 min)

```bash
npx prisma generate
npx prisma migrate dev --name init
npm run seed
```

Two things to watch for:

- The migration in `prisma/migrations/20260825120000_init/` is hand-written,
  because Prisma's engine binaries could not be downloaded in the sandbox I
  built this in. If `migrate dev` reports drift, delete that folder and run
  `npx prisma migrate dev --name init` again — Prisma will generate the SQL
  from `schema.prisma`, which is the authority. Commit whichever version ends up
  on disk.
- `npm run seed` should print `Seeded 45 feature flags across 5 tiers`. If the
  flag count is 0, the FeatureFlag table is empty and every tier will read as
  having no features.

## Step 5 — Deploy to Railway (~20 min)

1. [railway.app](https://railway.app) → **New Project → Deploy from GitHub repo**
   → `towntreats-eng/PageVault`. It picks up `railway.json` and builds the
   Dockerfile.
2. In the same project: **New → Database → PostgreSQL**.
3. In the app service's **Variables**, reference the database and add the rest:

   ```
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   SHOPIFY_API_KEY=<from Partner Dashboard>
   SHOPIFY_API_SECRET=<from Partner Dashboard>
   SHOPIFY_APP_HANDLE=<your app handle>
   SCOPES=read_themes
   NODE_ENV=production
   ```

4. **Settings → Networking → Generate Domain.** Copy the URL.
5. Add it back as `SHOPIFY_APP_URL`, then redeploy.
6. Check `https://<your-domain>/healthz` returns
   `{"status":"ok","database":"ok"}`. If `database` says `unreachable`, the
   `DATABASE_URL` reference is wrong.

## Step 6 — Point Shopify at the deployment

Set `application_url` and the three `redirect_urls` in `shopify.app.toml` to
your Railway domain, then:

```bash
npm run deploy
```

This pushes the app config, including the webhook subscriptions, to Shopify.

## Step 7 — Install and watch it (~10 min)

From the Partner Dashboard, install the app on your fresh development store.

**Screenshot these four:**

1. The OAuth consent screen (which scopes are requested).
2. The app's Home page after install, embedded in Shopify admin.
3. The same page at mobile width.
4. The Plan page.

Anything that 404s or 500s here is a Gate 0 failure, not a detail to fix later.

## Step 8 — Prove the compliance webhooks (~10 min)

This is the part that decides your first submission.

```bash
SHOPIFY_API_SECRET=<your secret> \
APP_URL=https://<your-railway-domain> \
SHOP=<your-dev-store>.myshopify.com \
node scripts/verify-webhooks.mjs
```

Expected output — six rows, every VALID one 2xx and every TAMPERED one **401**:

```
topic                     signature   status  expected  result
customers/data_request    VALID       200     2xx       PASS
customers/data_request    TAMPERED    401     401       PASS
customers/redact          VALID       200     2xx       PASS
customers/redact          TAMPERED    401     401       PASS
shop/redact               VALID       200     2xx       PASS
shop/redact               TAMPERED    401     401       PASS
```

**Screenshot that table.** A tampered request returning 200 or 500 instead of
401 is a documented rejection cause.

Then open **Privacy log** in the app admin. Every request you just sent appears
there with what was actually erased. Screenshot it — that page is the difference
between "the webhooks are implemented" and "I watched them work".

Optionally, also trigger the real thing from the Partner Dashboard
(**App setup → Compliance webhooks → Send test notification**) and confirm the
rows appear.

Note: the script sends `shop/redact` for `gate0-throwaway.myshopify.com`
deliberately. `shop/redact` purges everything for the shop it names, and you do
not want that aimed at your dev store.

---

## Gate 0 checklist

- [ ] $19 registration fee paid on the Partner account
- [ ] App created; `client_id` committed in `shopify.app.toml`
- [ ] `npx prisma migrate dev` applied cleanly; seed reports 45 flags
- [ ] Railway deployment live; `/healthz` returns `database: "ok"`
- [ ] Clean OAuth install on a **fresh** dev store, screenshotted
- [ ] Admin loads with no 404 and no 500, desktop and mobile, screenshotted
- [ ] `verify-webhooks.mjs` — all six rows PASS, screenshotted
- [ ] Privacy log shows the requests and what was erased, screenshotted

Do not start Phase 1 until every box is ticked on your screen.

---

## Two things worth starting now, in parallel

**Protected customer data access.** Phase 4 (reviews, wishlist, stock alerts)
needs level 2 protected customer data — name and email. That is requested in the
Partner Dashboard under **API Access → Protected customer data access** and
reviewed by Shopify. Starting it now costs nothing and removes a Phase 4 wait.

**The app name.** It has to be unique on the App Store, it goes in the listing,
the handle, the plan page URL and every screenshot. Changing it later is a
find-and-replace across all of those. Worth settling before Phase 1.
