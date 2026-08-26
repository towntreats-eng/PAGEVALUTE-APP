/**
 * Privacy request log.
 *
 * This page exists to be looked at. Gate 0 requires proof that the three
 * mandatory compliance webhooks fire and do what they claim — this is where
 * that becomes visible: every request Shopify sends is recorded here with what
 * was actually erased, so the effect can be seen rather than asserted.
 */

import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";

import { authenticate } from "../shopify.server";
import db from "../db.server";

const TYPE_LABELS: Record<string, string> = {
  CUSTOMER_DATA_REQUEST: "customers/data_request",
  CUSTOMER_REDACT: "customers/redact",
  SHOP_REDACT: "shop/redact",
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);

  const requests = await db.privacyRequest.findMany({
    where: { shopDomain: session.shop },
    orderBy: { receivedAt: "desc" },
    take: 50,
  });

  return {
    requests: requests.map((row) => ({
      id: row.id,
      type: TYPE_LABELS[row.type] ?? row.type,
      status: row.status,
      receivedAt: row.receivedAt.toISOString(),
      affected: summariseCounts(row.affectedCounts),
      error: row.error as string | null,
    })),
  };
};

function summariseCounts(counts: unknown): string {
  if (!counts || typeof counts !== "object") return "—";
  const entries = Object.entries(counts as Record<string, unknown>).filter(
    ([, value]) => typeof value === "number" && value > 0,
  );
  if (entries.length === 0) return "nothing to erase";
  return entries.map(([key, value]) => `${key}: ${value}`).join(", ");
}

export default function Privacy() {
  const { requests } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Privacy log">
      <s-section heading="What this page shows">
        <s-paragraph>
          Every data request and deletion request Shopify has sent for this store, and
          exactly what PageVault erased in response. Wishlist items and back-in-stock
          alerts are deleted outright. Reviews are anonymised: the rating stays so your
          store rating stays honest, while the name, email, review text and any photos are
          erased.
        </s-paragraph>
      </s-section>

      {requests.length === 0 ? (
        <s-section heading="No requests yet">
          <s-paragraph>
            Nothing has been received for this store. Requests appear here within seconds
            of Shopify sending them.
          </s-paragraph>
        </s-section>
      ) : (
        <s-section heading={`${requests.length} request${requests.length === 1 ? "" : "s"}`}>
          <s-table>
            <s-table-header-row>
              <s-table-header>Received</s-table-header>
              <s-table-header>Topic</s-table-header>
              <s-table-header>Status</s-table-header>
              <s-table-header>Erased</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {requests.map((row) => (
                <s-table-row key={row.id}>
                  <s-table-cell>{row.receivedAt}</s-table-cell>
                  <s-table-cell>{row.type}</s-table-cell>
                  <s-table-cell>
                    <s-badge tone={row.status === "FAILED" ? "critical" : "success"}>
                      {row.status}
                    </s-badge>
                  </s-table-cell>
                  <s-table-cell>{row.error ?? row.affected}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        </s-section>
      )}
    </s-page>
  );
}
