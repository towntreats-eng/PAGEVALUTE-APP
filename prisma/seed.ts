/**
 * Seeds the entitlement tables.
 *
 * FeatureFlag is the single source of truth for what a tier unlocks. This seed
 * writes the *initial* state only — after that the table is edited directly, so
 * changing what a tier includes never requires a deploy. Re-running the seed is
 * safe: it upserts, so hand edits to `enabled` survive unless the seed itself
 * changes that key.
 */

import { PrismaClient } from "@prisma/client";
import { expandCumulativeSeed } from "../app/lib/features.ts";
import { PLAN_DISPLAY, TIERS } from "../app/lib/tiers.ts";

const db = new PrismaClient();

async function main() {
  const seed = expandCumulativeSeed();
  let flagCount = 0;

  for (const tier of TIERS) {
    for (const grant of seed[tier]) {
      await db.featureFlag.upsert({
        where: { tier_featureKey: { tier, featureKey: grant.featureKey } },
        create: {
          tier,
          featureKey: grant.featureKey,
          enabled: true,
          limitValue: grant.limit ?? null,
        },
        update: {
          limitValue: grant.limit ?? null,
        },
      });
      flagCount += 1;
    }
  }

  for (const plan of PLAN_DISPLAY) {
    await db.planCatalog.upsert({
      where: { handle: plan.handle },
      create: {
        handle: plan.handle,
        tier: plan.tier,
        displayName: plan.displayName,
        priceInr: plan.priceInr,
        priceUsd: plan.priceUsd,
        capOrders: plan.capOrders,
        sortOrder: plan.sortOrder,
      },
      update: {
        displayName: plan.displayName,
        priceInr: plan.priceInr,
        priceUsd: plan.priceUsd,
        capOrders: plan.capOrders,
        sortOrder: plan.sortOrder,
      },
    });
  }

  console.log(`Seeded ${flagCount} feature flags across ${TIERS.length} tiers`);
  console.log(`Seeded ${PLAN_DISPLAY.length} plans`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
