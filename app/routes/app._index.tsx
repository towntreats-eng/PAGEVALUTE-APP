import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";

import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getEntitlements } from "../lib/entitlements.server";
import { PLAN_DISPLAY, displayCurrencyFor, formatPlanPrice } from "../lib/tiers";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopDomain = session.shop;

  const [shop, entitlements, counts] = await Promise.all([
    db.shop.findUnique({ where: { domain: shopDomain } }),
    getEntitlements(shopDomain),
    Promise.all([
      db.catalogItem.count({ where: { isListed: true } }),
      db.install.count({ where: { shopDomain, status: "ACTIVE" } }),
      db.privacyRequest.count({ where: { shopDomain } }),
    ]),
  ]);

  const [listedItems, activeInstalls, privacyRequests] = counts;
  const currency = displayCurrencyFor(shop ?? {});
  const plan = PLAN_DISPLAY.find((p) => p.tier === entitlements.tier);

  return {
    shopDomain,
    shopName: shop?.name ?? shopDomain,
    tier: entitlements.tier,
    subscribed: entitlements.subscribed,
    planLabel: plan
      ? `${plan.displayName} · ${formatPlanPrice(plan, currency)}`
      : entitlements.tier,
    enabledFeatures: Object.values(entitlements.features).filter((s) => s.enabled).length,
    listedItems,
    activeInstalls,
    privacyRequests,
  };
};

export default function Index() {
  const data = useLoaderData<typeof loader>();

  return (
    <s-page heading="PageVault" subheading={data.shopName}>
      <s-section heading="Setup status">
        <s-banner tone="info" heading="Phase 0 — foundation">
          <s-paragraph>
            OAuth, the three mandatory compliance webhooks, the database schema and this
            admin shell are in place. The page and section catalog arrives in Phase 1, and
            plan gating goes live in Phase 2.
          </s-paragraph>
        </s-banner>
      </s-section>

      <s-section heading="This store">
        <s-stack direction="block" gap="base">
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-text>Plan</s-text>
            <s-badge tone={data.subscribed ? "success" : "neutral"}>{data.planLabel}</s-badge>
          </s-stack>
          <s-paragraph>
            {data.enabledFeatures} feature{data.enabledFeatures === 1 ? "" : "s"} enabled ·{" "}
            {data.activeInstalls} block{data.activeInstalls === 1 ? "" : "s"} installed ·{" "}
            {data.listedItems} item{data.listedItems === 1 ? "" : "s"} in the catalog
          </s-paragraph>
          <s-paragraph>
            {data.privacyRequests} privacy request
            {data.privacyRequests === 1 ? "" : "s"} received for this store.
          </s-paragraph>
        </s-stack>
      </s-section>

      <s-section heading="What happens if you stop paying">
        <s-paragraph>
          Nothing on your storefront breaks. Every block keeps its layout and keeps
          rendering — only the dynamic parts switch off. No error, no blank space, no
          PageVault branding on your store.
        </s-paragraph>
      </s-section>
    </s-page>
  );
}
