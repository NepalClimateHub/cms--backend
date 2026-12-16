-- CreateEnum
CREATE TYPE "PortfolioVersion" AS ENUM ('DEFAULT', 'PRO');

-- CreateEnum
CREATE TYPE "PortfolioReviewStatus" AS ENUM (
  'DRAFT',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'NEEDS_CLARIFICATION'
);

-- Existing users can claim a username from Profile Settings before publishing.
ALTER TABLE "User" ADD COLUMN "username" VARCHAR(50);

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- A portfolio belongs directly to one CMS user. Shared identity fields remain
-- on User and are composed into public responses so they cannot become stale.
CREATE TABLE "nch_climate_portfolios" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "activeVersion" "PortfolioVersion" NOT NULL DEFAULT 'DEFAULT',
  "defaultDraft" JSONB,
  "defaultPublished" JSONB,
  "defaultStatus" "PortfolioReviewStatus" NOT NULL DEFAULT 'DRAFT',
  "defaultReviewMessage" TEXT,
  "defaultSubmittedAt" TIMESTAMPTZ(6),
  "defaultReviewedAt" TIMESTAMPTZ(6),
  "defaultReviewedById" TEXT,
  "proDraft" JSONB,
  "proPublished" JSONB,
  "proApplication" JSONB,
  "proApplicationStatus" "PortfolioReviewStatus" NOT NULL DEFAULT 'DRAFT',
  "proApplicationMessage" TEXT,
  "proApplicationSubmittedAt" TIMESTAMPTZ(6),
  "proApplicationReviewedAt" TIMESTAMPTZ(6),
  "proApplicationReviewedById" TEXT,
  "proStatus" "PortfolioReviewStatus" NOT NULL DEFAULT 'DRAFT',
  "proReviewMessage" TEXT,
  "proSubmittedAt" TIMESTAMPTZ(6),
  "proReviewedAt" TIMESTAMPTZ(6),
  "proReviewedById" TEXT,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "nch_climate_portfolios_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "nch_climate_portfolios_userId_key"
ON "nch_climate_portfolios"("userId");

CREATE INDEX "nch_climate_portfolios_activeVersion_idx"
ON "nch_climate_portfolios"("activeVersion");

CREATE INDEX "nch_climate_portfolios_defaultStatus_idx"
ON "nch_climate_portfolios"("defaultStatus");

CREATE INDEX "nch_climate_portfolios_proApplicationStatus_idx"
ON "nch_climate_portfolios"("proApplicationStatus");

CREATE INDEX "nch_climate_portfolios_proStatus_idx"
ON "nch_climate_portfolios"("proStatus");

ALTER TABLE "nch_climate_portfolios"
ADD CONSTRAINT "nch_climate_portfolios_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
