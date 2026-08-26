/**
 * shop/redact — mandatory compliance webhook.
 *
 * Sent 48 hours after a store uninstalls the app. Purges every row belonging
 * to that shop. The PrivacyRequest audit record is written after the purge and
 * survives it by design: it holds counts, not personal data.
 */

import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { handleShopRedact, type ShopRedactPayload } from "../lib/privacy";
import { prismaPrivacyStore } from "../lib/privacy.server";
import { invalidateEntitlements } from "../lib/entitlements.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { topic, shop, payload } = await authenticate.webhook(request);

  const body = payload as unknown as ShopRedactPayload;
  const normalised: ShopRedactPayload = {
    ...body,
    shop_domain: body?.shop_domain ?? shop,
  };

  try {
    const counts = await handleShopRedact(prismaPrivacyStore, normalised);
    invalidateEntitlements(normalised.shop_domain);
    console.log(`[${topic}] ${normalised.shop_domain}:`, counts);
  } catch (error) {
    console.error(`[${topic}] failed for ${normalised.shop_domain}`, error);
    await prismaPrivacyStore.recordPrivacyRequest({
      shopDomain: normalised.shop_domain,
      type: "SHOP_REDACT",
      status: "FAILED",
      error: error instanceof Error ? error.message : String(error),
    });
  }

  return new Response(null, { status: 200 });
};
