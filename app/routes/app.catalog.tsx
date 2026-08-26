import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";

import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getEntitlements } from "../lib/entitlements.server";
import { FEATURES } from "../lib/features";
import { limitFor } from "../lib/entitlements";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopDomain = session.shop;

  const [items, entitlements] = await Promise.all([
    db.catalogItem.findMany({
      where: { isListed: true },
      orderBy: [{ type: "asc" }, { name: "asc" }],
    }),
    getEntitlements(shopDomain),
  ]);

  return {
    items: items.map((item) => ({
      id: item.id,
      name: item.name,
      type: item.type,
      minTier: item.minTier,
      demoUrl: item.demoUrl,
    })),
    itemLimit: limitFor(entitlements, FEATURES.CATALOG_ITEMS),
    tier: entitlements.tier,
  };
};

export default function Catalog() {
  const { items, tier, itemLimit } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Catalog">
      {items.length === 0 ? (
        <s-section heading="Nothing listed yet">
          <s-stack direction="block" gap="base">
            <s-paragraph>
              The catalog is empty because no item has passed render verification yet.
              An item only appears here once it renders correctly at mobile and desktop
              width, both subscribed and unsubscribed. Built is not the same as listed.
            </s-paragraph>
            <s-paragraph>
              First ten items land in Phase 1: six pages and four sections.
            </s-paragraph>
          </s-stack>
        </s-section>
      ) : (
        <s-section heading={`${items.length} items`}>
          <s-table>
            <s-table-header-row>
              <s-table-header>Name</s-table-header>
              <s-table-header>Type</s-table-header>
              <s-table-header>Plan</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {items.map((item) => (
                <s-table-row key={item.id}>
                  <s-table-cell>{item.name}</s-table-cell>
                  <s-table-cell>{item.type}</s-table-cell>
                  <s-table-cell>
                    <s-badge>{item.minTier}</s-badge>
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        </s-section>
      )}

      <s-section heading="Your plan">
        <s-paragraph>
          You are on {tier}
          {itemLimit === null
            ? " with access to the full library."
            : ` — ${itemLimit} item${itemLimit === 1 ? "" : "s"} included.`}
        </s-paragraph>
      </s-section>
    </s-page>
  );
}
