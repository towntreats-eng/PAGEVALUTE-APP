/**
 * customers/data_request — mandatory compliance webhook.
 *
 * authenticate.webhook verifies the HMAC and throws a 401 Response when the
 * signature is invalid, which is exactly what Shopify's reviewer tests.
 * Shopify requires a 2xx on success and completion within 30 days.
 */

import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { handleCustomerDataRequest, type DataRequestPayload } from "../lib/privacy";
import { prismaPrivacyStore } from "../lib/privacy.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { topic, shop, payload } = await authenticate.webhook(request);

  const body = payload as unknown as DataRequestPayload;
  const normalised: DataRequestPayload = {
    ...body,
    shop_domain: body?.shop_domain ?? shop,
  };

  try {
    const data = await handleCustomerDataRequest(prismaPrivacyStore, normalised);
    console.log(
      `[${topic}] ${normalised.shop_domain}: assembled ${data.reviews.length} reviews, ` +
        `${data.wishlist.length} wishlist items, ${data.stockAlerts.length} stock alerts`,
    );
  } catch (error) {
    // Still 200: Shopify retries on non-2xx, and the request is recorded as
    // failed so it can be completed manually inside the 30-day window.
    console.error(`[${topic}] failed for ${normalised.shop_domain}`, error);
    await prismaPrivacyStore.recordPrivacyRequest({
      shopDomain: normalised.shop_domain,
      type: "CUSTOMER_DATA_REQUEST",
      status: "FAILED",
      error: error instanceof Error ? error.message : String(error),
    });
  }

  return new Response(null, { status: 200 });
};
