/**
 * Proves the two entitlement rules the brief calls non-negotiable:
 *   - gating is driven by the FeatureFlag rows, never by a hardcoded tier check
 *   - a lapsed subscription degrades to a clean, feature-off state rather than
 *     to an error
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  can,
  computeOverageState,
  limitFor,
  requiredTierFor,
  resolveEntitlements,
  toStorefrontPayload,
  unsubscribedEntitlements,
  withinLimit,
  type FlagRow,
} from "../app/lib/entitlements.ts";
import { FEATURES, expandCumulativeSeed } from "../app/lib/features.ts";
import { TIERS, tierAtLeast, tierForPlanHandle, nextTier } from "../app/lib/tiers.ts";

/** Build the flag table exactly the way prisma/seed.ts does. */
function seededFlags(): FlagRow[] {
  const seed = expandCumulativeSeed();
  const rows: FlagRow[] = [];
  for (const tier of TIERS) {
    for (const grant of seed[tier]) {
      rows.push({
        tier,
        featureKey: grant.featureKey,
        enabled: true,
        limitValue: grant.limit ?? null,
      });
    }
  }
  return rows;
}

const FLAGS = seededFlags();

describe("tier ladder", () => {
  it("orders tiers by rank, not by name", () => {
    assert.equal(tierAtLeast("GROWTH", "STARTER"), true);
    assert.equal(tierAtLeast("STARTER", "GROWTH"), false);
    assert.equal(tierAtLeast("PRO", "PRO"), true);
    assert.equal(nextTier("GROWTH"), "SCALE");
    assert.equal(nextTier("PRO"), null);
  });

  it("maps unknown plan handles to FREE instead of throwing", () => {
    assert.equal(tierForPlanHandle("growth"), "GROWTH");
    assert.equal(tierForPlanHandle("GROWTH"), "GROWTH");
    assert.equal(tierForPlanHandle("some-legacy-plan"), "FREE");
    assert.equal(tierForPlanHandle(null), "FREE");
  });
});

describe("feature seed", () => {
  it("is cumulative — Growth keeps everything Starter had", () => {
    const seed = expandCumulativeSeed();
    const starterKeys = seed.STARTER.map((g) => g.featureKey);
    const growthKeys = seed.GROWTH.map((g) => g.featureKey);
    for (const key of starterKeys) {
      assert.ok(growthKeys.includes(key), `GROWTH is missing ${key}`);
    }
    assert.ok(growthKeys.includes(FEATURES.REVIEWS_PHOTO));
  });

  it("caps the free tier's catalog access with a limit, not a separate feature", () => {
    const seed = expandCumulativeSeed();
    const free = seed.FREE.find((g) => g.featureKey === FEATURES.CATALOG_ITEMS);
    assert.equal(free?.limit, 5);
    const starter = seed.STARTER.find((g) => g.featureKey === FEATURES.CATALOG_ITEMS);
    assert.equal(starter?.limit, null, "paid tiers are unlimited");
  });
});

describe("resolveEntitlements", () => {
  const growthShop = {
    domain: "demo.myshopify.com",
    tier: "GROWTH" as const,
    orderCountThisPeriod: 120,
    subscriptionStatus: "ACTIVE",
    capOrders: 500,
  };

  it("unlocks the tier's features from the flag rows", () => {
    const ent = resolveEntitlements(growthShop, FLAGS);
    assert.equal(ent.tier, "GROWTH");
    assert.equal(ent.subscribed, true);
    assert.equal(can(ent, FEATURES.REVIEWS_PHOTO), true);
    assert.equal(can(ent, FEATURES.INDIA_PINCODE), true, "cumulative from Starter");
    assert.equal(can(ent, FEATURES.AB_TESTING), false, "Scale-only");
  });

  it("degrades a cancelled subscription to FREE, not to an error", () => {
    const ent = resolveEntitlements({ ...growthShop, subscriptionStatus: "CANCELLED" }, FLAGS);
    assert.equal(ent.tier, "FREE");
    assert.equal(ent.subscribed, false);
    assert.equal(can(ent, FEATURES.REVIEWS_PHOTO), false);
    assert.equal(can(ent, FEATURES.CATALOG_ITEMS), true, "free tier keeps its 5 items");
    assert.equal(limitFor(ent, FEATURES.CATALOG_ITEMS), 5);
  });

  it("treats a missing subscription the same as a lapsed one", () => {
    const ent = resolveEntitlements({ ...growthShop, subscriptionStatus: null }, FLAGS);
    assert.equal(ent.tier, "FREE");
    assert.equal(ent.subscribed, false);
  });

  it("survives an empty flag table without throwing", () => {
    const ent = resolveEntitlements(growthShop, []);
    assert.equal(ent.subscribed, true);
    assert.equal(can(ent, FEATURES.REVIEWS_PHOTO), false, "absent flag means disabled");
  });

  it("respects a flag that has been switched off in the database", () => {
    const patched = FLAGS.map((row) =>
      row.tier === "GROWTH" && row.featureKey === FEATURES.WISHLIST
        ? { ...row, enabled: false }
        : row,
    );
    const ent = resolveEntitlements(growthShop, patched);
    assert.equal(can(ent, FEATURES.WISHLIST), false, "data change, no deploy");
    assert.equal(can(ent, FEATURES.REVIEWS_PHOTO), true);
  });
});

describe("limits", () => {
  it("enforces the numeric ceiling", () => {
    const ent = resolveEntitlements(
      { domain: "s.myshopify.com", tier: "FREE", orderCountThisPeriod: 0 },
      FLAGS,
    );
    assert.equal(withinLimit(ent, FEATURES.CATALOG_ITEMS, 4), true);
    assert.equal(withinLimit(ent, FEATURES.CATALOG_ITEMS, 5), false);
  });

  it("treats an unlimited feature as always within limit", () => {
    const ent = resolveEntitlements(
      {
        domain: "s.myshopify.com",
        tier: "PRO",
        orderCountThisPeriod: 0,
        subscriptionStatus: "ACTIVE",
      },
      FLAGS,
    );
    assert.equal(withinLimit(ent, FEATURES.CATALOG_ITEMS, 9999), true);
  });
});

describe("order caps", () => {
  it("moves through OK, APPROACHING and EXCEEDED", () => {
    assert.equal(computeOverageState(100, 500), "OK");
    assert.equal(computeOverageState(450, 500), "APPROACHING");
    assert.equal(computeOverageState(501, 500), "EXCEEDED");
  });

  it("never flags an unlimited plan", () => {
    assert.equal(computeOverageState(1_000_000, null), "OK");
  });
});

describe("upgrade prompt", () => {
  it("names the cheapest tier that unlocks the blocked feature", () => {
    assert.equal(requiredTierFor(FEATURES.REVIEWS_PHOTO, FLAGS), "GROWTH");
    assert.equal(requiredTierFor(FEATURES.INDIA_PINCODE, FLAGS), "STARTER");
    assert.equal(requiredTierFor(FEATURES.AB_TESTING, FLAGS), "SCALE");
    assert.equal(requiredTierFor("not.a.feature", FLAGS), null);
  });
});

describe("storefront payload", () => {
  it("carries only tier, subscribed and the enabled feature keys", () => {
    const ent = resolveEntitlements(
      {
        domain: "demo.myshopify.com",
        tier: "STARTER",
        orderCountThisPeriod: 3,
        subscriptionStatus: "ACTIVE",
      },
      FLAGS,
    );
    const payload = toStorefrontPayload(ent);
    assert.deepEqual(Object.keys(payload).sort(), ["features", "subscribed", "tier"]);
    assert.ok(payload.features.includes(FEATURES.INDIA_COD_BADGE));
    assert.ok(!payload.features.includes(FEATURES.REVIEWS_PHOTO));
  });

  it("gives the unsubscribed render an empty, valid payload", () => {
    const payload = toStorefrontPayload(unsubscribedEntitlements("demo.myshopify.com"));
    assert.equal(payload.tier, "FREE");
    assert.equal(payload.subscribed, false);
    assert.deepEqual(payload.features, []);
  });
});
