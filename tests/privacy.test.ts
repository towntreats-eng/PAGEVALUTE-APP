/**
 * Proves the redaction logic actually erases data.
 *
 * These run against an in-memory PrivacyStore rather than Postgres, so they
 * verify the *decisions* — which rows are found, what is deleted, what is
 * anonymised, what is recorded — without needing a database. The Prisma
 * implementation of the same interface lives in app/lib/privacy.server.ts and
 * is exercised end to end by scripts/verify-webhooks.mjs against a running
 * deployment.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  handleCustomerDataRequest,
  handleCustomerRedact,
  handleShopRedact,
  parseCustomerIdentity,
  hasIdentity,
  type CustomerIdentity,
  type PrivacyRequestRecord,
  type PrivacyStore,
} from "../app/lib/privacy.ts";

interface FakeReview {
  id: string;
  shopDomain: string;
  productId: string;
  customerId: string | null;
  author: string | null;
  authorEmail: string | null;
  body: string | null;
  rating: number;
  status: string;
  photos: string[];
  createdAt: Date;
}

interface FakeWishlist {
  shopDomain: string;
  customerId: string;
  productId: string;
  createdAt: Date;
}

interface FakeAlert {
  shopDomain: string;
  customerId: string | null;
  variantId: string;
  email: string;
  createdAt: Date;
}

function createFakeStore() {
  const reviews: FakeReview[] = [];
  const wishlist: FakeWishlist[] = [];
  const alerts: FakeAlert[] = [];
  const auditLog: PrivacyRequestRecord[] = [];

  const matchesReview = (review: FakeReview, shopDomain: string, id: CustomerIdentity) =>
    review.shopDomain === shopDomain &&
    ((id.customerId != null && review.customerId === id.customerId) ||
      (id.email != null && review.authorEmail === id.email));

  const matchesAlert = (alert: FakeAlert, shopDomain: string, id: CustomerIdentity) =>
    alert.shopDomain === shopDomain &&
    ((id.customerId != null && alert.customerId === id.customerId) ||
      (id.email != null && alert.email === id.email));

  const store: PrivacyStore = {
    async findReviewIdsForCustomer(shopDomain, identity) {
      return reviews.filter((r) => matchesReview(r, shopDomain, identity)).map((r) => r.id);
    },
    async readReviewsForExport(shopDomain, identity) {
      return reviews
        .filter((r) => matchesReview(r, shopDomain, identity))
        .map((r) => ({
          id: r.id,
          productId: r.productId,
          rating: r.rating,
          body: r.body,
          author: r.author,
          createdAt: r.createdAt.toISOString(),
          photoCount: r.photos.length,
        }));
    },
    async readWishlistForExport(shopDomain, identity) {
      if (!identity.customerId) return [];
      return wishlist
        .filter((w) => w.shopDomain === shopDomain && w.customerId === identity.customerId)
        .map((w) => ({ productId: w.productId, createdAt: w.createdAt.toISOString() }));
    },
    async readStockAlertsForExport(shopDomain, identity) {
      return alerts
        .filter((a) => matchesAlert(a, shopDomain, identity))
        .map((a) => ({
          variantId: a.variantId,
          email: a.email,
          createdAt: a.createdAt.toISOString(),
        }));
    },
    async deleteReviewPhotos(reviewIds) {
      let deleted = 0;
      for (const review of reviews) {
        if (reviewIds.includes(review.id)) {
          deleted += review.photos.length;
          review.photos = [];
        }
      }
      return deleted;
    },
    async anonymiseReviews(reviewIds) {
      let updated = 0;
      for (const review of reviews) {
        if (!reviewIds.includes(review.id)) continue;
        review.customerId = null;
        review.author = null;
        review.authorEmail = null;
        review.body = null;
        review.status = "REDACTED";
        updated += 1;
      }
      return updated;
    },
    async deleteWishlistItems(shopDomain, identity) {
      if (!identity.customerId) return 0;
      const before = wishlist.length;
      for (let i = wishlist.length - 1; i >= 0; i -= 1) {
        const item = wishlist[i];
        if (item.shopDomain === shopDomain && item.customerId === identity.customerId) {
          wishlist.splice(i, 1);
        }
      }
      return before - wishlist.length;
    },
    async deleteStockAlerts(shopDomain, identity) {
      const before = alerts.length;
      for (let i = alerts.length - 1; i >= 0; i -= 1) {
        if (matchesAlert(alerts[i], shopDomain, identity)) alerts.splice(i, 1);
      }
      return before - alerts.length;
    },
    async purgeShop(shopDomain) {
      const countAndRemove = <T extends { shopDomain: string }>(list: T[]) => {
        const before = list.length;
        for (let i = list.length - 1; i >= 0; i -= 1) {
          if (list[i].shopDomain === shopDomain) list.splice(i, 1);
        }
        return before - list.length;
      };
      const photos = reviews
        .filter((r) => r.shopDomain === shopDomain)
        .reduce((sum, r) => sum + r.photos.length, 0);

      return {
        reviewPhotos: photos,
        reviews: countAndRemove(reviews),
        wishlistItems: countAndRemove(wishlist),
        stockAlerts: countAndRemove(alerts),
        installs: 0,
        events: 0,
        sessions: 0,
        subscriptions: 0,
        shops: 1,
      };
    },
    async recordPrivacyRequest(entry) {
      auditLog.push(entry);
    },
  };

  return { store, reviews, wishlist, alerts, auditLog };
}

function seedFixture(fake: ReturnType<typeof createFakeStore>) {
  fake.reviews.push(
    {
      id: "rev-1",
      shopDomain: "demo.myshopify.com",
      productId: "gid://shopify/Product/1",
      customerId: "1001",
      author: "Priya S",
      authorEmail: "priya@example.com",
      body: "Loved it, delivered to Unjha in two days.",
      rating: 5,
      status: "PUBLISHED",
      photos: ["photo-a", "photo-b"],
      createdAt: new Date("2026-01-05T10:00:00Z"),
    },
    {
      id: "rev-2",
      shopDomain: "demo.myshopify.com",
      productId: "gid://shopify/Product/2",
      customerId: "2002",
      author: "Someone Else",
      authorEmail: "other@example.com",
      body: "Fine.",
      rating: 4,
      status: "PUBLISHED",
      photos: [],
      createdAt: new Date("2026-01-06T10:00:00Z"),
    },
  );
  fake.wishlist.push(
    {
      shopDomain: "demo.myshopify.com",
      customerId: "1001",
      productId: "gid://shopify/Product/3",
      createdAt: new Date(),
    },
    {
      shopDomain: "demo.myshopify.com",
      customerId: "2002",
      productId: "gid://shopify/Product/4",
      createdAt: new Date(),
    },
  );
  fake.alerts.push(
    {
      shopDomain: "demo.myshopify.com",
      customerId: "1001",
      variantId: "gid://shopify/ProductVariant/9",
      email: "priya@example.com",
      createdAt: new Date(),
    },
    {
      shopDomain: "demo.myshopify.com",
      customerId: null,
      variantId: "gid://shopify/ProductVariant/10",
      email: "priya@example.com",
      createdAt: new Date(),
    },
  );
}

describe("parseCustomerIdentity", () => {
  it("normalises id and lowercases email", () => {
    const identity = parseCustomerIdentity({
      shop_domain: "demo.myshopify.com",
      customer: { id: 1001, email: "  Priya@Example.COM " },
    });
    assert.equal(identity.customerId, "1001");
    assert.equal(identity.email, "priya@example.com");
    assert.equal(hasIdentity(identity), true);
  });

  it("reports no identity when the payload carries neither id nor email", () => {
    const identity = parseCustomerIdentity({ shop_domain: "demo.myshopify.com", customer: {} });
    assert.equal(hasIdentity(identity), false);
  });
});

describe("customers/redact", () => {
  it("erases the customer's data and leaves everyone else untouched", async () => {
    const fake = createFakeStore();
    seedFixture(fake);

    const result = await handleCustomerRedact(fake.store, {
      shop_domain: "demo.myshopify.com",
      customer: { id: 1001, email: "priya@example.com" },
    });

    assert.equal(result.reviewsAnonymised, 1);
    assert.equal(result.reviewPhotosDeleted, 2);
    assert.equal(result.wishlistItemsDeleted, 1);
    assert.equal(result.stockAlertsDeleted, 2, "both the id-matched and email-matched alerts go");

    const redacted = fake.reviews.find((r) => r.id === "rev-1")!;
    assert.equal(redacted.customerId, null);
    assert.equal(redacted.author, null);
    assert.equal(redacted.authorEmail, null);
    assert.equal(redacted.body, null);
    assert.equal(redacted.status, "REDACTED");
    assert.equal(redacted.photos.length, 0);
    assert.equal(redacted.rating, 5, "the rating survives so the store's score stays honest");

    const untouched = fake.reviews.find((r) => r.id === "rev-2")!;
    assert.equal(untouched.authorEmail, "other@example.com");
    assert.equal(untouched.body, "Fine.");
    assert.equal(fake.wishlist.length, 1);
    assert.equal(fake.wishlist[0].customerId, "2002");
  });

  it("matches on email alone when no customer id is supplied", async () => {
    const fake = createFakeStore();
    seedFixture(fake);

    const result = await handleCustomerRedact(fake.store, {
      shop_domain: "demo.myshopify.com",
      customer: { email: "priya@example.com" },
    });

    assert.equal(result.reviewsAnonymised, 1);
    assert.equal(result.stockAlertsDeleted, 2);
    assert.equal(result.wishlistItemsDeleted, 0, "wishlist rows key on customer id only");
  });

  it("records an audit row with what was erased", async () => {
    const fake = createFakeStore();
    seedFixture(fake);

    await handleCustomerRedact(fake.store, {
      shop_domain: "demo.myshopify.com",
      customer: { id: 1001, email: "priya@example.com" },
    });

    assert.equal(fake.auditLog.length, 1);
    const entry = fake.auditLog[0];
    assert.equal(entry.type, "CUSTOMER_REDACT");
    assert.equal(entry.status, "COMPLETED");
    assert.deepEqual(entry.affectedCounts, {
      reviewsAnonymised: 1,
      reviewPhotosDeleted: 2,
      wishlistItemsDeleted: 1,
      stockAlertsDeleted: 2,
    });
  });

  it("is a no-op, not a crash, when the payload has no identity", async () => {
    const fake = createFakeStore();
    seedFixture(fake);

    const result = await handleCustomerRedact(fake.store, {
      shop_domain: "demo.myshopify.com",
      customer: {},
    });

    assert.deepEqual(result, {
      reviewsAnonymised: 0,
      reviewPhotosDeleted: 0,
      wishlistItemsDeleted: 0,
      stockAlertsDeleted: 0,
    });
    assert.equal(fake.reviews.length, 2, "nothing was erased");
    assert.equal(fake.auditLog.length, 1, "but the request is still recorded");
  });

  it("is idempotent — Shopify retries must not double-count", async () => {
    const fake = createFakeStore();
    seedFixture(fake);
    const payload = {
      shop_domain: "demo.myshopify.com",
      customer: { id: 1001, email: "priya@example.com" },
    };

    await handleCustomerRedact(fake.store, payload);
    const second = await handleCustomerRedact(fake.store, payload);

    assert.equal(second.reviewsAnonymised, 0);
    assert.equal(second.wishlistItemsDeleted, 0);
    assert.equal(second.stockAlertsDeleted, 0);
  });
});

describe("customers/data_request", () => {
  it("returns everything held about the customer", async () => {
    const fake = createFakeStore();
    seedFixture(fake);

    const data = await handleCustomerDataRequest(fake.store, {
      shop_domain: "demo.myshopify.com",
      customer: { id: 1001, email: "priya@example.com" },
      data_request: { id: 9999 },
    });

    assert.equal(data.reviews.length, 1);
    assert.equal(data.reviews[0].photoCount, 2);
    assert.equal(data.wishlist.length, 1);
    assert.equal(data.stockAlerts.length, 2);
    assert.equal(fake.auditLog[0].payloadId, "9999");
  });

  it("returns an empty export rather than failing when identity is missing", async () => {
    const fake = createFakeStore();
    seedFixture(fake);

    const data = await handleCustomerDataRequest(fake.store, {
      shop_domain: "demo.myshopify.com",
    });

    assert.deepEqual(data.reviews, []);
    assert.deepEqual(data.wishlist, []);
    assert.deepEqual(data.stockAlerts, []);
  });
});

describe("shop/redact", () => {
  it("purges every row for the shop and records the counts", async () => {
    const fake = createFakeStore();
    seedFixture(fake);

    const counts = await handleShopRedact(fake.store, { shop_domain: "demo.myshopify.com" });

    assert.equal(counts.reviews, 2);
    assert.equal(counts.reviewPhotos, 2);
    assert.equal(counts.wishlistItems, 2);
    assert.equal(counts.stockAlerts, 2);
    assert.equal(fake.reviews.length, 0);
    assert.equal(fake.wishlist.length, 0);
    assert.equal(fake.alerts.length, 0);

    const entry = fake.auditLog.at(-1)!;
    assert.equal(entry.type, "SHOP_REDACT");
    assert.equal(entry.status, "COMPLETED");
  });
});
