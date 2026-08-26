/**
 * Prisma implementation of PrivacyStore.
 *
 * Every method here is deliberately explicit about *what* it erases. If you
 * add a model that holds customer-linked data, add it here in the same commit
 * — an unlisted model is a failed app review.
 */

import db from "../db.server";
import type {
  CustomerIdentity,
  ExportedReview,
  ExportedStockAlert,
  ExportedWishlistItem,
  PrivacyRequestRecord,
  PrivacyStore,
  ShopPurgeCounts,
} from "./privacy";

/**
 * Matches a customer by Shopify customer id and/or email — either may be all we
 * get. Note that Prisma treats `OR: []` as matching nothing, which is the
 * behaviour we want: no identity means touch no rows. The handlers in
 * privacy.ts short-circuit before reaching here anyway.
 */
function customerWhere(shopDomain: string, identity: CustomerIdentity) {
  const or: Array<{ customerId: string } | { authorEmail: string }> = [];
  if (identity.customerId) or.push({ customerId: identity.customerId });
  if (identity.email) or.push({ authorEmail: identity.email });
  return { shopDomain, OR: or };
}

function alertWhere(shopDomain: string, identity: CustomerIdentity) {
  const or: Array<{ customerId: string } | { email: string }> = [];
  if (identity.customerId) or.push({ customerId: identity.customerId });
  if (identity.email) or.push({ email: identity.email });
  return { shopDomain, OR: or };
}

export const prismaPrivacyStore: PrivacyStore = {
  async findReviewIdsForCustomer(shopDomain, identity) {
    const rows = await db.review.findMany({
      where: customerWhere(shopDomain, identity),
      select: { id: true },
    });
    return rows.map((row) => row.id);
  },

  async readReviewsForExport(shopDomain, identity): Promise<ExportedReview[]> {
    const rows = await db.review.findMany({
      where: customerWhere(shopDomain, identity),
      include: { _count: { select: { photos: true } } },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((row) => ({
      id: row.id,
      productId: row.productId,
      rating: row.rating,
      body: row.body,
      author: row.author,
      createdAt: row.createdAt.toISOString(),
      photoCount: row._count.photos,
    }));
  },

  async readWishlistForExport(shopDomain, identity): Promise<ExportedWishlistItem[]> {
    if (!identity.customerId) return [];
    const rows = await db.wishlistItem.findMany({
      where: { shopDomain, customerId: identity.customerId },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((row) => ({
      productId: row.productId,
      createdAt: row.createdAt.toISOString(),
    }));
  },

  async readStockAlertsForExport(shopDomain, identity): Promise<ExportedStockAlert[]> {
    const rows = await db.stockAlert.findMany({
      where: alertWhere(shopDomain, identity),
      orderBy: { createdAt: "asc" },
    });
    return rows.map((row) => ({
      variantId: row.variantId,
      email: row.email,
      createdAt: row.createdAt.toISOString(),
    }));
  },

  async deleteReviewPhotos(reviewIds) {
    if (reviewIds.length === 0) return 0;
    // TODO(Phase 4): also delete the objects from photo storage once photo
    // upload exists. Until then no photo rows can be created, so this is
    // complete for the data the app actually holds today.
    const result = await db.reviewPhoto.deleteMany({
      where: { reviewId: { in: reviewIds } },
    });
    return result.count;
  },

  async anonymiseReviews(reviewIds) {
    if (reviewIds.length === 0) return 0;
    const result = await db.review.updateMany({
      where: { id: { in: reviewIds } },
      data: {
        customerId: null,
        author: null,
        authorEmail: null,
        body: null,
        status: "REDACTED",
        redactedAt: new Date(),
      },
    });
    return result.count;
  },

  async deleteWishlistItems(shopDomain, identity) {
    if (!identity.customerId) return 0;
    const result = await db.wishlistItem.deleteMany({
      where: { shopDomain, customerId: identity.customerId },
    });
    return result.count;
  },

  async deleteStockAlerts(shopDomain, identity) {
    const result = await db.stockAlert.deleteMany({
      where: alertWhere(shopDomain, identity),
    });
    return result.count;
  },

  async purgeShop(shopDomain): Promise<ShopPurgeCounts> {
    return db.$transaction(async (tx) => {
      const reviewIds = (
        await tx.review.findMany({ where: { shopDomain }, select: { id: true } })
      ).map((r) => r.id);

      const reviewPhotos = await tx.reviewPhoto.deleteMany({
        where: { reviewId: { in: reviewIds } },
      });
      const reviews = await tx.review.deleteMany({ where: { shopDomain } });
      const wishlistItems = await tx.wishlistItem.deleteMany({ where: { shopDomain } });
      const stockAlerts = await tx.stockAlert.deleteMany({ where: { shopDomain } });
      const installs = await tx.install.deleteMany({ where: { shopDomain } });
      const events = await tx.event.deleteMany({ where: { shopDomain } });
      const subscriptions = await tx.subscription.deleteMany({ where: { shopDomain } });
      const sessions = await tx.session.deleteMany({ where: { shop: shopDomain } });
      const shops = await tx.shop.deleteMany({ where: { domain: shopDomain } });

      return {
        reviews: reviews.count,
        reviewPhotos: reviewPhotos.count,
        wishlistItems: wishlistItems.count,
        stockAlerts: stockAlerts.count,
        installs: installs.count,
        events: events.count,
        sessions: sessions.count,
        subscriptions: subscriptions.count,
        shops: shops.count,
      };
    });
  },

  async recordPrivacyRequest(entry: PrivacyRequestRecord) {
    await db.privacyRequest.create({
      data: {
        shopDomain: entry.shopDomain,
        type: entry.type,
        status: entry.status,
        payloadId: entry.payloadId ?? null,
        customerId: entry.customerId ?? null,
        customerEmail: entry.customerEmail ?? null,
        affectedCounts: entry.affectedCounts ?? undefined,
        error: entry.error ?? null,
        completedAt: entry.status === "RECEIVED" ? null : new Date(),
      },
    });
  },
};
