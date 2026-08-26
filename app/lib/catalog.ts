/**
 * The catalog, as data.
 *
 * A catalog item is an (archetype, style) pair — one Liquid block plus a CSS
 * preset — not a Liquid file of its own. That is forced by the platform: a
 * theme app extension may hold at most 30 app blocks and 100 KB of Liquid in
 * total, enforced at deploy. See extensions/README.md.
 *
 * `blockHandle` must match the filename in extensions/pagevault-blocks/blocks/
 * exactly; `styleVariant` must match a value in that block's `style` setting.
 */

export type ThemeArch = "OS2" | "HORIZON";

export interface CatalogSeedItem {
  slug: string;
  name: string;
  type: "SECTION" | "PAGE";
  blockHandle: string;
  styleVariant: string;
  funnelStage: "ACQUISITION" | "CONSIDERATION" | "CONVERSION" | "POST_PURCHASE";
  nicheTags: string[];
  styleTags: string[];
  indiaFeatures: string[];
  themeCompat: ThemeArch[];
  minTier: "FREE" | "STARTER" | "GROWTH" | "SCALE" | "PRO";
  description: string;
}

const BEAUTY = ["beauty", "skincare", "wellness"];
const BOTH: ThemeArch[] = ["OS2", "HORIZON"];

export const CATALOG_SEED: CatalogSeedItem[] = [
  {
    slug: "editorial-hero",
    name: "Editorial hero",
    type: "SECTION",
    blockHandle: "pv-hero",
    styleVariant: "clean",
    funnelStage: "ACQUISITION",
    nicheTags: BEAUTY,
    styleTags: ["minimal", "centred", "airy"],
    indiaFeatures: [],
    themeCompat: BOTH,
    minTier: "FREE",
    description: "Centred hero with generous whitespace. Reads as a magazine opener rather than a banner ad.",
  },
  {
    slug: "split-hero",
    name: "Split hero",
    type: "SECTION",
    blockHandle: "pv-hero",
    styleVariant: "bold",
    funnelStage: "ACQUISITION",
    nicheTags: BEAUTY,
    styleTags: ["bold", "split", "high-contrast"],
    indiaFeatures: [],
    themeCompat: BOTH,
    minTier: "FREE",
    description: "Image on one side, oversized headline on the other, with a solid call to action.",
  },
  {
    slug: "ingredient-cards",
    name: "Ingredient cards",
    type: "SECTION",
    blockHandle: "pv-benefits",
    styleVariant: "clean",
    funnelStage: "CONSIDERATION",
    nicheTags: BEAUTY,
    styleTags: ["cards", "bordered", "calm"],
    indiaFeatures: [],
    themeCompat: BOTH,
    minTier: "FREE",
    description: "Bordered cards for what is inside the bottle — one ingredient or benefit per card, with an optional icon.",
  },
  {
    slug: "numbered-benefits",
    name: "Numbered benefits",
    type: "SECTION",
    blockHandle: "pv-benefits",
    styleVariant: "bold",
    funnelStage: "CONSIDERATION",
    nicheTags: BEAUTY,
    styleTags: ["editorial", "numbered", "rules"],
    indiaFeatures: [],
    themeCompat: BOTH,
    minTier: "FREE",
    description: "Numbered claims under thick rules. Reads as a considered argument, not a feature list.",
  },
  {
    slug: "routine-timeline",
    name: "Routine timeline",
    type: "SECTION",
    blockHandle: "pv-routine",
    styleVariant: "clean",
    funnelStage: "CONSIDERATION",
    nicheTags: BEAUTY,
    styleTags: ["timeline", "vertical", "instructional"],
    indiaFeatures: [],
    themeCompat: BOTH,
    minTier: "FREE",
    description: "Vertical how-to-use timeline. Answers the question that stops most first-time skincare buyers.",
  },
  {
    slug: "routine-steps",
    name: "Routine steps",
    type: "SECTION",
    blockHandle: "pv-routine",
    styleVariant: "bold",
    funnelStage: "CONSIDERATION",
    nicheTags: BEAUTY,
    styleTags: ["cards", "horizontal", "bold"],
    indiaFeatures: [],
    themeCompat: BOTH,
    minTier: "FREE",
    description: "Steps as side-by-side tiles with oversized numerals. Scans in one glance on desktop.",
  },
  {
    slug: "assurance-strip",
    name: "Assurance strip",
    type: "SECTION",
    blockHandle: "pv-trust-bar",
    styleVariant: "clean",
    funnelStage: "CONVERSION",
    nicheTags: BEAUTY,
    styleTags: ["minimal", "inline", "dividers"],
    indiaFeatures: ["cod", "upi", "gst"],
    themeCompat: BOTH,
    minTier: "FREE",
    description: "A quiet single-line strip of delivery and payment assurances, divided by hairlines.",
  },
  {
    slug: "assurance-tiles",
    name: "Assurance tiles",
    type: "SECTION",
    blockHandle: "pv-trust-bar",
    styleVariant: "bold",
    funnelStage: "CONVERSION",
    nicheTags: BEAUTY,
    styleTags: ["tiles", "filled", "prominent"],
    indiaFeatures: ["cod", "upi", "gst"],
    themeCompat: BOTH,
    minTier: "FREE",
    description: "The same assurances as filled tiles, for stores that want them to carry weight near the buy button.",
  },
  {
    slug: "review-cards",
    name: "Review cards",
    type: "SECTION",
    blockHandle: "pv-social-proof",
    styleVariant: "clean",
    funnelStage: "CONVERSION",
    nicheTags: BEAUTY,
    styleTags: ["cards", "three-up", "quiet"],
    indiaFeatures: [],
    themeCompat: BOTH,
    minTier: "FREE",
    description: "Three customer quotes side by side, with stars only where a rating was actually entered.",
  },
  {
    slug: "featured-quote",
    name: "Featured quote",
    type: "SECTION",
    blockHandle: "pv-social-proof",
    styleVariant: "bold",
    funnelStage: "CONVERSION",
    nicheTags: BEAUTY,
    styleTags: ["display", "centred", "editorial"],
    indiaFeatures: [],
    themeCompat: BOTH,
    minTier: "FREE",
    description: "One quote at display size. For the single testimonial worth stopping the page for.",
  },
  {
    slug: "faq-list",
    name: "FAQ list",
    type: "SECTION",
    blockHandle: "pv-faq",
    styleVariant: "clean",
    funnelStage: "CONVERSION",
    nicheTags: BEAUTY,
    styleTags: ["accordion", "bordered", "compact"],
    indiaFeatures: [],
    themeCompat: BOTH,
    minTier: "FREE",
    description: "Compact accordion built on native details/summary — works with keyboard and screen readers, no JavaScript.",
  },
  {
    slug: "faq-editorial",
    name: "FAQ editorial",
    type: "SECTION",
    blockHandle: "pv-faq",
    styleVariant: "bold",
    funnelStage: "CONVERSION",
    nicheTags: BEAUTY,
    styleTags: ["accordion", "large-type", "minimal"],
    indiaFeatures: [],
    themeCompat: BOTH,
    minTier: "FREE",
    description: "The same accordion at larger type with more air, for a dedicated FAQ page.",
  },
];

/**
 * Deep link into the theme editor with the block ready to place.
 *
 * Needs the theme app extension's UUID, which only exists after
 * `shopify app deploy`. Returns null when it is unknown — the catalog then
 * says so rather than handing the merchant a link that goes nowhere.
 */
export function themeEditorDeepLink(options: {
  shopDomain: string;
  themeId: string | null;
  extensionUuid: string | null;
  blockHandle: string;
  template?: string;
}): string | null {
  const { shopDomain, themeId, extensionUuid, blockHandle, template = "product" } = options;
  if (!themeId || !extensionUuid) return null;

  const params = new URLSearchParams({
    template,
    addAppBlockId: `${extensionUuid}/${blockHandle}`,
    target: "mainSection",
  });

  return `https://${shopDomain}/admin/themes/${themeId}/editor?${params.toString()}`;
}
