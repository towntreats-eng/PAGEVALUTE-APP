import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";

import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getEntitlements } from "../lib/entitlements.server";
import { planSelectionUrl, APP_HANDLE } from "../lib/billing.server";
import { PLAN_DISPLAY, displayCurrencyFor, formatPlanPrice } from "../lib/tiers";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopDomain = session.shop;

  const [shop, entitlements] = await Promise.all([
    db.shop.findUnique({ where: { domain: shopDomain } }),
    getEntitlements(shopDomain),
  ]);

  const currency = displayCurrencyFor(shop ?? {});

  return {
    currentTier: entitlements.tier,
    ordersUsed: entitlements.ordersUsed,
    capOrders: entitlements.capOrders,
    overageState: entitlements.overageState,
    planSelectionUrl: planSelectionUrl(shopDomain, APP_HANDLE),
    plans: PLAN_DISPLAY.map((plan) => ({
      handle: plan.handle,
      tier: plan.tier,
      displayName: plan.displayName,
      price: formatPlanPrice(plan, currency),
      capOrders: plan.capOrders,
    })),
  };
};

export default function Plan() {
  const data = useLoaderData<typeof loader>();

  return (
    <s-page heading="Plan">
      {data.overageState === "EXCEEDED" ? (
        <s-section>
          <s-banner tone="warning" heading="Order limit passed">
            <s-paragraph>
              This store has processed {data.ordersUsed} orders against a limit of{" "}
              {data.capOrders}. Your storefront keeps working exactly as it is — moving up
              a plan raises the limit.
            </s-paragraph>
          </s-banner>
        </s-section>
      ) : null}

      <s-section heading="Plans">
        <s-table>
          <s-table-header-row>
            <s-table-header>Plan</s-table-header>
            <s-table-header>Price</s-table-header>
            <s-table-header>Orders included</s-table-header>
            <s-table-header>Status</s-table-header>
          </s-table-header-row>
          <s-table-body>
            {data.plans.map((plan) => (
              <s-table-row key={plan.handle}>
                <s-table-cell>{plan.displayName}</s-table-cell>
                <s-table-cell>{plan.price}</s-table-cell>
                <s-table-cell>
                  {plan.capOrders === null ? "Unlimited" : `Up to ${plan.capOrders}`}
                </s-table-cell>
                <s-table-cell>
                  {plan.tier === data.currentTier ? (
                    <s-badge tone="success">Current</s-badge>
                  ) : (
                    ""
                  )}
                </s-table-cell>
              </s-table-row>
            ))}
          </s-table-body>
        </s-table>
      </s-section>

      <s-section heading="Change plan">
        <s-stack direction="block" gap="base">
          <s-paragraph>
            Plans are billed by Shopify and appear on your regular Shopify invoice.
            Selecting, upgrading, downgrading and cancelling all happen on Shopify&apos;s own
            plan page.
          </s-paragraph>
          <s-button href={data.planSelectionUrl} target="_top" variant="primary">
            View plans
          </s-button>
        </s-stack>
      </s-section>

      <s-section heading="If your plan lapses">
        <s-paragraph>
          Your pages keep rendering. The layout stays intact and nothing shows an error or
          a blank space — only the dynamic features pause until you resubscribe.
        </s-paragraph>
      </s-section>
    </s-page>
  );
}
