/**
 * Event log.
 *
 * feature_blocked is the row that matters: it records exactly which locked
 * feature a merchant tried to use, which is the only upgrade prompt that
 * converts. Writes are fire-and-forget — analytics must never fail a request.
 */

import db from "../db.server";
import type { TierName } from "./tiers";

export type EventTypeName =
  | "VIEW"
  | "DEMO_OPEN"
  | "INSTALL"
  | "UPGRADE"
  | "DOWNGRADE"
  | "CHURN"
  | "FEATURE_BLOCKED"
  | "CAP_APPROACHING"
  | "CAP_EXCEEDED";

export interface RecordEventInput {
  shopDomain: string;
  type: EventTypeName;
  featureKey?: string | null;
  requiredTier?: TierName | null;
  itemId?: string | null;
  metadata?: Record<string, unknown> | null;
}

export async function recordEvent(input: RecordEventInput): Promise<void> {
  try {
    await db.event.create({
      data: {
        shopDomain: input.shopDomain,
        type: input.type,
        featureKey: input.featureKey ?? null,
        requiredTier: input.requiredTier ?? null,
        itemId: input.itemId ?? null,
        metadata: input.metadata ?? undefined,
      },
    });
  } catch (error) {
    console.error("[events] failed to record", input.type, error);
  }
}

export function recordEventAsync(input: RecordEventInput): void {
  void recordEvent(input);
}
