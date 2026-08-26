/**
 * customers/redact — mandatory compliance webhook.
 *
 * This one actually deletes. See app/lib/privacy.ts for the policy:
 * wishlists and stock alerts are hard-deleted, reviews are anonymised and
 * their photos removed.
 */

import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { handleCustomerRedact, type CustomerRedactPayload } from "../lib/privacy";
import { prismaPrivacyStore } from "../lib/privacy.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { topic, shop, payload } = await authenticate.webhook(request);

  const body = payload as unknown as CustomerRedactPayload;
  const normalised: CustomerRedactPayload = {
    ...body,
    shop_domain: body?.shop_domain ?? shop,
  };

  try {
    const result = await handleCustomerRedact(prismaPrivacyStore, normalised);
    console.log(`[${topic}] ${normalised.shop_domain}:`, result);
  } catch (error) {
    console.error(`[${topic}] failed for ${normalised.shop_domain}`, error);
    await prismaPrivacyStore.recordPrivacyRequest({
      shopDomain: normalised.shop_domain,
      type: "CUSTOMER_REDACT",
      status: "FAILED",
      error: error instanceof Error ? error.message : String(error),
    });
  }

  return new Response(null, { status: 200 });
};
