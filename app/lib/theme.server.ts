/**
 * Published theme lookup and architecture detection.
 *
 * Needed for two things:
 *   1. The theme editor deep link, which requires the theme's id.
 *   2. Compatibility. Horizon and OS 2.0 accept app blocks in different places,
 *      so an item whose `themeCompat` excludes the detected architecture is
 *      shown as unavailable rather than installed broken.
 *
 * GraphQL Admin API only. Requires the read_themes scope.
 */

import db from "../db.server";

const PUBLISHED_THEME_QUERY = `#graphql
  query PageVaultPublishedTheme {
    themes(first: 1, roles: [MAIN]) {
      nodes {
        id
        name
        role
      }
    }
  }
`;

export interface PublishedTheme {
  /** Numeric id, extracted from the GID — the theme editor URL wants the number. */
  id: string | null;
  name: string | null;
  architecture: "OS2" | "HORIZON" | null;
}

interface AdminGraphqlClient {
  graphql: (query: string, options?: Record<string, unknown>) => Promise<Response>;
}

/** "gid://shopify/OnlineStoreTheme/123456789" -> "123456789" */
export function numericIdFromGid(gid: string | null | undefined): string | null {
  if (!gid) return null;
  const parts = gid.split("/");
  const last = parts[parts.length - 1];
  return /^\d+$/.test(last) ? last : null;
}

/**
 * Horizon themes are named "Horizon" by default, but a merchant can rename a
 * theme to anything. Name matching is therefore a hint, not proof — which is
 * why an unknown architecture is reported as null and the catalog treats it as
 * "we don't know" rather than guessing.
 */
function detectArchitecture(name: string | null): "OS2" | "HORIZON" | null {
  if (!name) return null;
  return /horizon/i.test(name) ? "HORIZON" : "OS2";
}

export async function getPublishedTheme(
  admin: AdminGraphqlClient,
  shopDomain: string,
): Promise<PublishedTheme> {
  const empty: PublishedTheme = { id: null, name: null, architecture: null };

  try {
    const response = await admin.graphql(PUBLISHED_THEME_QUERY);
    const body = await response.json();
    const node = body?.data?.themes?.nodes?.[0];
    if (!node) return empty;

    const architecture = detectArchitecture(node.name ?? null);

    if (architecture) {
      await db.shop
        .updateMany({ where: { domain: shopDomain }, data: { themeArchitecture: architecture } })
        .catch(() => {});
    }

    return { id: numericIdFromGid(node.id), name: node.name ?? null, architecture };
  } catch (error) {
    // The catalog still renders without this; items just cannot offer a deep
    // link. Failing soft beats failing the whole page.
    console.error("[theme] published theme lookup failed", error);
    return empty;
  }
}
