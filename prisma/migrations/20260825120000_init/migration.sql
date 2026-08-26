-- PageVault initial migration (Phase 0)
-- Mirrors prisma/schema.prisma. Apply with `prisma migrate deploy`.

-- CreateEnum
CREATE TYPE "Tier" AS ENUM ('FREE', 'STARTER', 'GROWTH', 'SCALE', 'PRO');
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'PENDING', 'DECLINED', 'EXPIRED', 'FROZEN', 'CANCELLED');
CREATE TYPE "OverageState" AS ENUM ('OK', 'APPROACHING', 'EXCEEDED');
CREATE TYPE "CatalogItemType" AS ENUM ('PAGE', 'SECTION');
CREATE TYPE "FunnelStage" AS ENUM ('ACQUISITION', 'CONSIDERATION', 'CONVERSION', 'POST_PURCHASE');
CREATE TYPE "ThemeArchitecture" AS ENUM ('OS2', 'HORIZON');
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'PUBLISHED', 'REJECTED', 'REDACTED');
CREATE TYPE "InstallStatus" AS ENUM ('ACTIVE', 'REMOVED', 'FAILED');
CREATE TYPE "EventType" AS ENUM ('VIEW', 'DEMO_OPEN', 'INSTALL', 'UPGRADE', 'DOWNGRADE', 'CHURN', 'FEATURE_BLOCKED', 'CAP_APPROACHING', 'CAP_EXCEEDED');
CREATE TYPE "PrivacyRequestType" AS ENUM ('CUSTOMER_DATA_REQUEST', 'CUSTOMER_REDACT', 'SHOP_REDACT');
CREATE TYPE "PrivacyRequestStatus" AS ENUM ('RECEIVED', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "isOnline" BOOLEAN NOT NULL DEFAULT false,
    "scope" TEXT,
    "expires" TIMESTAMP(3),
    "accessToken" TEXT NOT NULL,
    "userId" BIGINT,
    "firstName" TEXT,
    "lastName" TEXT,
    "email" TEXT,
    "accountOwner" BOOLEAN NOT NULL DEFAULT false,
    "locale" TEXT,
    "collaborator" BOOLEAN DEFAULT false,
    "emailVerified" BOOLEAN DEFAULT false,
    "refreshToken" TEXT,
    "refreshTokenExpires" TIMESTAMP(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shop" (
    "domain" TEXT NOT NULL,
    "shopifyGid" TEXT,
    "name" TEXT,
    "email" TEXT,
    "countryCode" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "locale" TEXT,
    "timezone" TEXT,
    "themeArchitecture" "ThemeArchitecture",
    "tier" "Tier" NOT NULL DEFAULT 'FREE',
    "orderCountThisPeriod" INTEGER NOT NULL DEFAULT 0,
    "periodStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "periodEnd" TIMESTAMP(3),
    "installedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uninstalledAt" TIMESTAMP(3),
    "scopes" TEXT,
    "onboardedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Shop_pkey" PRIMARY KEY ("domain")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" TEXT NOT NULL,
    "shopDomain" TEXT NOT NULL,
    "tier" "Tier" NOT NULL,
    "planHandle" TEXT,
    "shopifySubscriptionGid" TEXT,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING',
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "priceAmount" DECIMAL(12,2),
    "trialEndsAt" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "capOrders" INTEGER,
    "overageState" "OverageState" NOT NULL DEFAULT 'OK',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeatureFlag" (
    "id" TEXT NOT NULL,
    "tier" "Tier" NOT NULL,
    "featureKey" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "limitValue" INTEGER,
    "notes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeatureFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanCatalog" (
    "handle" TEXT NOT NULL,
    "tier" "Tier" NOT NULL,
    "displayName" TEXT NOT NULL,
    "priceInr" DECIMAL(12,2) NOT NULL,
    "priceUsd" DECIMAL(12,2) NOT NULL,
    "capOrders" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanCatalog_pkey" PRIMARY KEY ("handle")
);

-- CreateTable
CREATE TABLE "CatalogItem" (
    "id" TEXT NOT NULL,
    "type" "CatalogItemType" NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nicheTags" TEXT[],
    "styleTags" TEXT[],
    "funnelStage" "FunnelStage",
    "indiaFeatures" TEXT[],
    "blockHandle" TEXT NOT NULL,
    "styleVariant" TEXT,
    "themeCompat" "ThemeArchitecture"[],
    "minTier" "Tier" NOT NULL DEFAULT 'FREE',
    "demoUrl" TEXT,
    "version" TEXT NOT NULL DEFAULT '1.0.0',
    "changelog" TEXT,
    "isListed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CatalogItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Install" (
    "id" TEXT NOT NULL,
    "shopDomain" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "themeId" TEXT,
    "status" "InstallStatus" NOT NULL DEFAULT 'ACTIVE',
    "installedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" TIMESTAMP(3),

    CONSTRAINT "Install_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Review" (
    "id" TEXT NOT NULL,
    "shopDomain" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "customerId" TEXT,
    "author" TEXT,
    "authorEmail" TEXT,
    "body" TEXT,
    "rating" INTEGER NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "redactedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewPhoto" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WishlistItem" (
    "id" TEXT NOT NULL,
    "shopDomain" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WishlistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockAlert" (
    "id" TEXT NOT NULL,
    "shopDomain" TEXT NOT NULL,
    "customerId" TEXT,
    "variantId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PincodeRule" (
    "id" TEXT NOT NULL,
    "courier" TEXT NOT NULL,
    "pincode" TEXT NOT NULL,
    "codAvailable" BOOLEAN NOT NULL DEFAULT false,
    "prepaidAvailable" BOOLEAN NOT NULL DEFAULT true,
    "etaDays" INTEGER,
    "datasetVersion" TEXT NOT NULL,
    "refreshedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PincodeRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "shopDomain" TEXT NOT NULL,
    "type" "EventType" NOT NULL,
    "featureKey" TEXT,
    "requiredTier" "Tier",
    "itemId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivacyRequest" (
    "id" TEXT NOT NULL,
    "shopDomain" TEXT NOT NULL,
    "type" "PrivacyRequestType" NOT NULL,
    "status" "PrivacyRequestStatus" NOT NULL DEFAULT 'RECEIVED',
    "payloadId" TEXT,
    "customerId" TEXT,
    "customerEmail" TEXT,
    "affectedCounts" JSONB,
    "error" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "PrivacyRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Session_shop_idx" ON "Session"("shop");
CREATE UNIQUE INDEX "Shop_shopifyGid_key" ON "Shop"("shopifyGid");
CREATE INDEX "Shop_tier_idx" ON "Shop"("tier");
CREATE INDEX "Shop_uninstalledAt_idx" ON "Shop"("uninstalledAt");
CREATE UNIQUE INDEX "Subscription_shopDomain_key" ON "Subscription"("shopDomain");
CREATE INDEX "Subscription_status_idx" ON "Subscription"("status");
CREATE INDEX "Subscription_planHandle_idx" ON "Subscription"("planHandle");
CREATE INDEX "FeatureFlag_featureKey_idx" ON "FeatureFlag"("featureKey");
CREATE UNIQUE INDEX "FeatureFlag_tier_featureKey_key" ON "FeatureFlag"("tier", "featureKey");
CREATE UNIQUE INDEX "PlanCatalog_tier_key" ON "PlanCatalog"("tier");
CREATE UNIQUE INDEX "CatalogItem_slug_key" ON "CatalogItem"("slug");
CREATE INDEX "CatalogItem_type_idx" ON "CatalogItem"("type");
CREATE INDEX "CatalogItem_minTier_idx" ON "CatalogItem"("minTier");
CREATE INDEX "CatalogItem_isListed_idx" ON "CatalogItem"("isListed");
CREATE INDEX "Install_shopDomain_idx" ON "Install"("shopDomain");
CREATE INDEX "Install_itemId_idx" ON "Install"("itemId");
CREATE INDEX "Review_shopDomain_productId_idx" ON "Review"("shopDomain", "productId");
CREATE INDEX "Review_shopDomain_customerId_idx" ON "Review"("shopDomain", "customerId");
CREATE INDEX "Review_shopDomain_authorEmail_idx" ON "Review"("shopDomain", "authorEmail");
CREATE INDEX "Review_status_idx" ON "Review"("status");
CREATE INDEX "ReviewPhoto_reviewId_idx" ON "ReviewPhoto"("reviewId");
CREATE INDEX "WishlistItem_shopDomain_customerId_idx" ON "WishlistItem"("shopDomain", "customerId");
CREATE UNIQUE INDEX "WishlistItem_shopDomain_customerId_productId_key" ON "WishlistItem"("shopDomain", "customerId", "productId");
CREATE INDEX "StockAlert_shopDomain_customerId_idx" ON "StockAlert"("shopDomain", "customerId");
CREATE INDEX "StockAlert_shopDomain_email_idx" ON "StockAlert"("shopDomain", "email");
CREATE UNIQUE INDEX "StockAlert_shopDomain_variantId_email_key" ON "StockAlert"("shopDomain", "variantId", "email");
CREATE INDEX "PincodeRule_pincode_idx" ON "PincodeRule"("pincode");
CREATE UNIQUE INDEX "PincodeRule_courier_pincode_key" ON "PincodeRule"("courier", "pincode");
CREATE INDEX "Event_shopDomain_type_idx" ON "Event"("shopDomain", "type");
CREATE INDEX "Event_type_createdAt_idx" ON "Event"("type", "createdAt");
CREATE INDEX "Event_featureKey_idx" ON "Event"("featureKey");
CREATE INDEX "PrivacyRequest_shopDomain_type_idx" ON "PrivacyRequest"("shopDomain", "type");
CREATE INDEX "PrivacyRequest_status_idx" ON "PrivacyRequest"("status");

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_shopDomain_fkey" FOREIGN KEY ("shopDomain") REFERENCES "Shop"("domain") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Install" ADD CONSTRAINT "Install_shopDomain_fkey" FOREIGN KEY ("shopDomain") REFERENCES "Shop"("domain") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Install" ADD CONSTRAINT "Install_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "CatalogItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Review" ADD CONSTRAINT "Review_shopDomain_fkey" FOREIGN KEY ("shopDomain") REFERENCES "Shop"("domain") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReviewPhoto" ADD CONSTRAINT "ReviewPhoto_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_shopDomain_fkey" FOREIGN KEY ("shopDomain") REFERENCES "Shop"("domain") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockAlert" ADD CONSTRAINT "StockAlert_shopDomain_fkey" FOREIGN KEY ("shopDomain") REFERENCES "Shop"("domain") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Event" ADD CONSTRAINT "Event_shopDomain_fkey" FOREIGN KEY ("shopDomain") REFERENCES "Shop"("domain") ON DELETE CASCADE ON UPDATE CASCADE;
