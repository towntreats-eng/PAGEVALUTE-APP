import type { LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useSearchParams } from "react-router";

import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getEntitlements } from "../lib/entitlements.server";
import { getPublishedTheme } from "../lib/theme.server";
import { themeEditorDeepLink } from "../lib/catalog";
import { limitFor, can } from "../lib/entitlements";
import { FEATURES } from "../lib/features";

const FUNNEL_STAGES = ["ACQUISITION", "CONSIDERATION", "CONVERSION", "POST_PURCHASE"] as const;
type FunnelStage = (typeof FUNNEL_STAGES)[number];

const FUNNEL_LABELS: Record<FunnelStage, string> = {
  ACQUISITION: "Acquisition",
  CONSIDERATION: "Consideration",
  CONVERSION: "Conversion",
  POST_PURCHASE: "Post-purchase",
};

/** Query params come from the URL, so they are untrusted until checked. */
function parseStage(value: string | null): FunnelStage | null {
  return FUNNEL_STAGES.includes(value as FunnelStage) ? (value as FunnelStage) : null;
}

/** The subset of CatalogItem this page reads. */
interface CatalogRow {
  id: string;
  slug: string;
  name: string;
  type: string;
  blockHandle: string;
  styleVariant: string | null;
  funnelStage: FunnelStage | null;
  styleTags: string[];
  indiaFeatures: string[];
  themeCompat: string[];
  minTier: string;
  changelog: string | null;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shopDomain = session.shop;
  const url = new URL(request.url);

  const stage = parseStage(url.searchParams.get("stage"));
  const style = url.searchParams.get("style") === "bold" ? "bold" : url.searchParams.get("style") === "clean" ? "clean" : null;

  const [items, entitlements, theme] = await Promise.all([
    db.catalogItem.findMany({
      where: {
        isListed: true,
        ...(stage ? { funnelStage: stage } : {}),
        ...(style ? { styleVariant: style } : {}),
      },
      orderBy: [{ funnelStage: "asc" }, { name: "asc" }],
    }),
    getEntitlements(shopDomain),
    getPublishedTheme(admin, shopDomain),
  ]);

  const totalBuilt = await db.catalogItem.count();
  const extensionUuid = process.env.PAGEVAULT_EXTENSION_UUID ?? null;
  const itemLimit = limitFor(entitlements, FEATURES.CATALOG_ITEMS);
  const fullLibrary = can(entitlements, FEATURES.CATALOG_FULL_LIBRARY);

  return {
    shopDomain,
    stage: stage ?? "",
    style: style ?? "",
    tier: entitlements.tier,
    itemLimit,
    fullLibrary,
    totalBuilt,
    theme: { name: theme.name, architecture: theme.architecture, known: Boolean(theme.id) },
    extensionReady: Boolean(extensionUuid),
    items: (items as CatalogRow[]).map((item) => {
      const compatible = !theme.architecture || item.themeCompat.includes(theme.architecture);

      return {
        id: item.id,
        slug: item.slug,
        name: item.name,
        type: item.type,
        style: item.styleVariant,
        stage: item.funnelStage ? FUNNEL_LABELS[item.funnelStage] : "",
        description: item.changelog,
        tags: item.styleTags,
        india: item.indiaFeatures,
        minTier: item.minTier,
        compatible,
        addUrl: compatible
          ? themeEditorDeepLink({
              shopDomain,
              themeId: theme.id,
              extensionUuid,
              blockHandle: item.blockHandle,
            })
          : null,
      };
    }),
  };
};

export default function Catalog() {
  const data = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();

  const visible = data.items.length;
  const capped = data.itemLimit !== null && visible > data.itemLimit;

  return (
    <s-page heading="Catalog">
      {data.totalBuilt > 0 && visible === 0 ? (
        <s-section heading="Nothing listed yet">
          <s-stack direction="block" gap="base">
            <s-paragraph>
              {data.totalBuilt} item{data.totalBuilt === 1 ? " is" : "s are"} built, but none has
              been marked as listed yet. An item only appears here once it has been checked at
              mobile and desktop width, both subscribed and unsubscribed.
            </s-paragraph>
            <s-paragraph>Built is not the same as listed — that check is deliberate.</s-paragraph>
          </s-stack>
        </s-section>
      ) : null}

      {data.totalBuilt === 0 ? (
        <s-section heading="Catalog is empty">
          <s-paragraph>
            No items have been seeded. Run <s-text>npm run seed</s-text> against this
            environment&apos;s database.
          </s-paragraph>
        </s-section>
      ) : null}

      {visible > 0 ? (
        <>
          <s-section heading="Filter">
            <Form method="get">
              <s-stack direction="inline" gap="base" alignItems="end">
                <s-select name="stage" label="Funnel stage" value={data.stage}>
                  <s-option value="">All stages</s-option>
                  <s-option value="ACQUISITION">Acquisition</s-option>
                  <s-option value="CONSIDERATION">Consideration</s-option>
                  <s-option value="CONVERSION">Conversion</s-option>
                  <s-option value="POST_PURCHASE">Post-purchase</s-option>
                </s-select>
                <s-select name="style" label="Style" value={data.style}>
                  <s-option value="">All styles</s-option>
                  <s-option value="clean">Clean</s-option>
                  <s-option value="bold">Bold</s-option>
                </s-select>
                <s-button type="submit">Apply</s-button>
                {searchParams.toString() ? (
                  <s-button href="/app/catalog" variant="tertiary">
                    Clear
                  </s-button>
                ) : null}
              </s-stack>
            </Form>
          </s-section>

          {!data.extensionReady ? (
            <s-section>
              <s-banner tone="warning" heading="Theme extension not deployed yet">
                <s-paragraph>
                  Items are listed below, but &quot;Add to store&quot; needs the theme app
                  extension&apos;s id. Run <s-text>npm run deploy</s-text>, then set{" "}
                  <s-text>PAGEVAULT_EXTENSION_UUID</s-text> in this environment. Until then no
                  link is shown rather than one that goes nowhere.
                </s-paragraph>
              </s-banner>
            </s-section>
          ) : null}

          {data.theme.known ? (
            <s-section heading="Your theme">
              <s-paragraph>
                {data.theme.name}
                {data.theme.architecture ? ` · detected as ${data.theme.architecture}` : ""}.
                Items that do not support this architecture are marked below and cannot be added.
              </s-paragraph>
            </s-section>
          ) : null}

          <s-section heading={`${visible} item${visible === 1 ? "" : "s"}`}>
            <s-stack direction="block" gap="large">
              {data.items.map((item, index) => {
                const lockedByPlan = capped && index >= (data.itemLimit ?? 0);

                return (
                  <s-box key={item.id} padding="base" borderWidth="base" borderRadius="base">
                    <s-stack direction="block" gap="small-200">
                      <s-stack direction="inline" gap="small-200" alignItems="center">
                        <s-heading>{item.name}</s-heading>
                        <s-badge>{item.stage}</s-badge>
                        {item.style ? <s-badge tone="info">{item.style}</s-badge> : null}
                        {item.india.length > 0 ? (
                          <s-badge tone="success">India pack</s-badge>
                        ) : null}
                      </s-stack>

                      {item.description ? <s-paragraph>{item.description}</s-paragraph> : null}

                      {!item.compatible ? (
                        <s-badge tone="neutral">
                          Coming soon for {data.theme.architecture}
                        </s-badge>
                      ) : lockedByPlan ? (
                        <s-stack direction="inline" gap="small-200" alignItems="center">
                          <s-badge tone="caution">Beyond your plan&apos;s {data.itemLimit} items</s-badge>
                          <s-button href="/app/plan" variant="secondary">
                            See plans
                          </s-button>
                        </s-stack>
                      ) : item.addUrl ? (
                        <s-button href={item.addUrl} target="_top" variant="primary">
                          Add to store
                        </s-button>
                      ) : (
                        <s-paragraph>
                          Available once the theme extension is deployed.
                        </s-paragraph>
                      )}
                    </s-stack>
                  </s-box>
                );
              })}
            </s-stack>
          </s-section>

          <s-section heading="Your plan">
            <s-paragraph>
              You are on {data.tier}
              {data.fullLibrary
                ? " with access to the full library."
                : data.itemLimit === null
                  ? "."
                  : ` — ${data.itemLimit} item${data.itemLimit === 1 ? "" : "s"} included.`}
            </s-paragraph>
          </s-section>
        </>
      ) : null}
    </s-page>
  );
}
