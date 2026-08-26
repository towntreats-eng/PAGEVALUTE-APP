/**
 * GDPR / CPRA compliance logic — pure, storage-agnostic.
 *
 * Shopify's #1 cause of first-submission rejection is compliance webhooks that
 * don't genuinely do what they claim. PageVault stores customer-linked data
 * (reviews, wishlists, stock alerts), so customers/redact has to actually erase
 * it — not log a TODO.
 *
 * Redaction policy, decided once and applied everywhere:
 *   - WishlistItem  -> hard delete. Pure customer data, no merchant value.
 *   - StockAlert    -> hard delete. Contains an email address by definition.
 *   - Review        -> anonymise. The rating stays (the merchant's aggregate
 *                     score is their data), everything identifying is erased:
 *                     customerId, author, authorEmail, and the free-text body,
 *                     which can contain anything. Photos are deleted outright
 *                     because a photo of a person is personal data.
 *
 * Shopify permits "delete or anonymise". Anonymising reviews keeps a merchant's
 * star rating honest instead of silently changing it, which matters because the
 * brief forbids fabricated ratings — we can't delete the row and keep the count.
 */

export interface CustomerIdentity {
  customerId?: string;
  email?: string;
}

export interface DataRequestPayload {
  shop_id?: number | string;
  shop_domain: string;
  orders_requested?: Array<number | string>;
  customer?: { id?: number | string; email?: string; phone?: string };
  data_request?: { id?: number | string };
}

export interface CustomerRedactPayload {
  shop_id?: number | string;
  shop_domain: string;
  customer?: { id?: number | string; email?: string; phone?: string };
  orders_to_redact?: Array<number | string>;
}

export interface ShopRedactPayload {
  shop_id?: number | string;
  shop_domain: string;
}

export function parseCustomerIdentity(
  payload: DataRequestPayload | CustomerRedactPayload,
): CustomerIdentity {
  const raw = payload.customer ?? {};
  const identity: CustomerIdentity = {};
  if (raw.id !== undefined && raw.id !== null && `${raw.id}`.length > 0) {
    identity.customerId = `${raw.id}`;
  }
  if (typeof raw.email === "string" && raw.email.trim().length > 0) {
    identity.email = raw.email.trim().toLowerCase();
  }
  return identity;
}

export function hasIdentity(identity: CustomerIdentity): boolean {
  return Boolean(identity.customerId || identity.email);
}

/** Everything the compliance handlers need from storage. */
export interface PrivacyStore {
  findReviewIdsForCustomer(shopDomain: string, identity: CustomerIdentity): Promise<string[]>;
  readReviewsForExport(shopDomain: string, identity: CustomerIdentity): Promise<ExportedReview[]>;
  readWishlistForExport(shopDomain: string, identity: CustomerIdentity): Promise<ExportedWishlistItem[]>;
  readStockAlertsForExport(shopDomain: string, identity: CustomerIdentity): Promise<ExportedStockAlert[]>;

  deleteReviewPhotos(reviewIds: string[]): Promise<number>;
  anonymiseReviews(reviewIds: string[]): Promise<number>;
  deleteWishlistItems(shopDomain: string, identity: CustomerIdentity): Promise<number>;
  deleteStockAlerts(shopDomain: string, identity: CustomerIdentity): Promise<number>;

  purgeShop(shopDomain: string): Promise<ShopPurgeCounts>;

  recordPrivacyRequest(entry: PrivacyRequestRecord): Promise<void>;
}

export interface ExportedReview {
  id: string;
  productId: string;
  rating: number;
  body: string | null;
  author: string | null;
  createdAt: string;
  photoCount: number;
}

export interface ExportedWishlistItem {
  productId: string;
  createdAt: string;
}

export interface ExportedStockAlert {
  variantId: string;
  email: string;
  createdAt: string;
}

export interface ShopPurgeCounts {
  reviews: number;
  reviewPhotos: number;
  wishlistItems: number;
  stockAlerts: number;
  installs: number;
  events: number;
  sessions: number;
  subscriptions: number;
  shops: number;
}

export interface PrivacyRequestRecord {
  shopDomain: string;
  type: "CUSTOMER_DATA_REQUEST" | "CUSTOMER_REDACT" | "SHOP_REDACT";
  status: "RECEIVED" | "COMPLETED" | "FAILED";
  payloadId?: string | null;
  customerId?: string | null;
  customerEmail?: string | null;
  affectedCounts?: Record<string, number> | null;
  error?: string | null;
}

export interface CustomerDataExport {
  shopDomain: string;
  customer: CustomerIdentity;
  reviews: ExportedReview[];
  wishlist: ExportedWishlistItem[];
  stockAlerts: ExportedStockAlert[];
  generatedAt: string;
}

/**
 * customers/data_request — assemble everything we hold about one customer so
 * the store owner can hand it over. We return it to the caller rather than
 * emailing it, so the route can decide how to deliver.
 */
export async function handleCustomerDataRequest(
  store: PrivacyStore,
  payload: DataRequestPayload,
): Promise<CustomerDataExport> {
  const identity = parseCustomerIdentity(payload);
  const shopDomain = payload.shop_domain;

  const empty: CustomerDataExport = {
    shopDomain,
    customer: identity,
    reviews: [],
    wishlist: [],
    stockAlerts: [],
    generatedAt: new Date().toISOString(),
  };

  if (!hasIdentity(identity)) {
    await store.recordPrivacyRequest({
      shopDomain,
      type: "CUSTOMER_DATA_REQUEST",
      status: "COMPLETED",
      payloadId: payload.data_request?.id ? `${payload.data_request.id}` : null,
      affectedCounts: { reviews: 0, wishlist: 0, stockAlerts: 0 },
    });
    return empty;
  }

  const [reviews, wishlist, stockAlerts] = await Promise.all([
    store.readReviewsForExport(shopDomain, identity),
    store.readWishlistForExport(shopDomain, identity),
    store.readStockAlertsForExport(shopDomain, identity),
  ]);

  await store.recordPrivacyRequest({
    shopDomain,
    type: "CUSTOMER_DATA_REQUEST",
    status: "COMPLETED",
    payloadId: payload.data_request?.id ? `${payload.data_request.id}` : null,
    customerId: identity.customerId ?? null,
    customerEmail: identity.email ?? null,
    affectedCounts: {
      reviews: reviews.length,
      wishlist: wishlist.length,
      stockAlerts: stockAlerts.length,
    },
  });

  return { ...empty, reviews, wishlist, stockAlerts };
}

export interface RedactionResult {
  reviewsAnonymised: number;
  reviewPhotosDeleted: number;
  wishlistItemsDeleted: number;
  stockAlertsDeleted: number;
}

/**
 * customers/redact — actually erase the customer's data.
 * Photos are deleted before the review rows are anonymised so that a failure
 * mid-way leaves us with fewer photos, never with orphaned ones.
 */
export async function handleCustomerRedact(
  store: PrivacyStore,
  payload: CustomerRedactPayload,
): Promise<RedactionResult> {
  const identity = parseCustomerIdentity(payload);
  const shopDomain = payload.shop_domain;

  const result: RedactionResult = {
    reviewsAnonymised: 0,
    reviewPhotosDeleted: 0,
    wishlistItemsDeleted: 0,
    stockAlertsDeleted: 0,
  };

  if (!hasIdentity(identity)) {
    await store.recordPrivacyRequest({
      shopDomain,
      type: "CUSTOMER_REDACT",
      status: "COMPLETED",
      affectedCounts: { ...result },
    });
    return result;
  }

  const reviewIds = await store.findReviewIdsForCustomer(shopDomain, identity);
  if (reviewIds.length > 0) {
    result.reviewPhotosDeleted = await store.deleteReviewPhotos(reviewIds);
    result.reviewsAnonymised = await store.anonymiseReviews(reviewIds);
  }
  result.wishlistItemsDeleted = await store.deleteWishlistItems(shopDomain, identity);
  result.stockAlertsDeleted = await store.deleteStockAlerts(shopDomain, identity);

  await store.recordPrivacyRequest({
    shopDomain,
    type: "CUSTOMER_REDACT",
    status: "COMPLETED",
    customerId: identity.customerId ?? null,
    customerEmail: identity.email ?? null,
    affectedCounts: { ...result },
  });

  return result;
}

/**
 * shop/redact — purge everything for the store. Shopify sends this 48 hours
 * after uninstall; the requirement is that nothing of the store's data remains.
 * The PrivacyRequest audit row is written last and deliberately survives the
 * purge (it holds no personal data, only counts).
 */
export async function handleShopRedact(
  store: PrivacyStore,
  payload: ShopRedactPayload,
): Promise<ShopPurgeCounts> {
  const shopDomain = payload.shop_domain;
  const counts = await store.purgeShop(shopDomain);

  await store.recordPrivacyRequest({
    shopDomain,
    type: "SHOP_REDACT",
    status: "COMPLETED",
    affectedCounts: { ...counts },
  });

  return counts;
}
