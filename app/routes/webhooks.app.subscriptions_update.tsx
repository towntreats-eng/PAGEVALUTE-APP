/**
 * app_subscriptions/update — keeps Shop.tier in step with what Shopify has
 * actually charged for.
 *
 * Under Shopify App Pricing, Shopify owns the plan selection page and the
 * charge. Our job is only to hear about the change and unlock (or lock) the
 * matching feature set. The plan is mapped to a tier through
 * PLAN_HANDLE_TO_TIER — never inferred from a price.
 */

import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { applyTier } from "../lib/shop.server";
import { recordEvent } from "../lib/events.server";
import { tierForPlanHandle, tierRank, type TierName } from "../lib/tiers";
import db from "../db.server";

/** Shopify sends the subscription either wrapped or at the top level. */
interface SubscriptionPayload {
  app_subscription?: SubscriptionBody;
  status?: string;
  name?: string;
  plan_handle?: string;
  admin_graphql_api_id?: string;
}

interface SubscriptionBody {
  status?: string;
  name?: string;
  plan_handle?: string;
  admin_graphql_api_id?: string;
}

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);

  const body = payload as unknown as SubscriptionPayload;
  const subscription: SubscriptionBody = body?.app_subscription ?? body ?? {};

  const status = String(subscription.status ?? "").toUpperCase();
  const planHandle = subscription.plan_handle ?? subscription.name ?? null;
  const gid = subscription.admin_graphql_api_id ?? null;

  const previous = await db.shop.findUnique({
    where: { domain: shop },
    select: { tier: true },
  });

  const nextTier: TierName = status === "ACTIVE" ? tierForPlanHandle(planHandle) : "FREE";

  await applyTier(shop, nextTier, {
    planHandle,
    shopifySubscriptionGid: gid,
    status: status === "ACTIVE" ? "ACTIVE" : "CANCELLED",
  });

  if (previous) {
    const before = previous.tier as TierName;
    if (tierRank(nextTier) > tierRank(before)) {
      await recordEvent({
        shopDomain: shop,
        type: "UPGRADE",
        metadata: { from: before, to: nextTier },
      });
    } else if (tierRank(nextTier) < tierRank(before)) {
      await recordEvent({
        shopDomain: shop,
        type: "DOWNGRADE",
        metadata: { from: before, to: nextTier },
      });
    }
  }

  console.log(`[${topic}] ${shop} -> ${nextTier} (${status})`);
  return new Response(null, { status: 200 });
};
