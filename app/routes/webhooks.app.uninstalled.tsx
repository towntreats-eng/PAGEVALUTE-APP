import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { markUninstalled } from "../lib/shop.server";
import { recordEvent } from "../lib/events.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, session, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  // Webhooks can fire more than once, and after the app is already gone.
  if (session) {
    await db.session.deleteMany({ where: { shop } });
  }

  // Note the order: record the churn event first, because markUninstalled
  // does not delete data — shop/redact does, 48 hours later.
  await recordEvent({ shopDomain: shop, type: "CHURN" });
  await markUninstalled(shop);

  return new Response(null, { status: 200 });
};
