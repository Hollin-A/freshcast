-- Receipt photo input was removed; drop its S3 key column
ALTER TABLE "SalesEntry" DROP COLUMN "receiptKey";
