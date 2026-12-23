-- Details from the stock register (SPF_Products_fixed.xlsx) shown on product pages.
ALTER TABLE "Product" ADD COLUMN "pearlCount" INTEGER;
ALTER TABLE "Product" ADD COLUMN "designCode" TEXT;
ALTER TABLE "Product" ADD COLUMN "stoneDetail" TEXT;
