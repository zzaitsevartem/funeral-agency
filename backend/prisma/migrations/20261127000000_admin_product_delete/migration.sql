ALTER TABLE "OrderLine" DROP CONSTRAINT "OrderLine_productId_fkey";
ALTER TABLE "OrderLine" ALTER COLUMN "productId" DROP NOT NULL;
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
