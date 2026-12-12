-- V5__catalog_search.sql
-- Storefront catalogue: brand + list price (MRP), and the indexes that make filtered / sorted /
-- paginated listing and search fast. Additive and nullable => safe while older versions still run.
-- NOTE: product-service validates its entities against this schema (ddl-auto=validate), so run this
-- migration (inventory-service owns Flyway) BEFORE deploying the new product-service.

ALTER TABLE products ADD COLUMN IF NOT EXISTS brand VARCHAR(100);
ALTER TABLE products ADD COLUMN IF NOT EXISTS mrp   NUMERIC(12,2);
DO $$ BEGIN
    ALTER TABLE products ADD CONSTRAINT chk_products_mrp CHECK (mrp IS NULL OR mrp >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Partial indexes cover only active rows: inactive products are never listed, so the indexes stay
-- small and every listing predicate starts with is_active.
CREATE INDEX IF NOT EXISTS idx_products_active_updated  ON products (updated_at DESC, id) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_products_active_created  ON products (created_at DESC, id) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_products_active_price    ON products (price, id)           WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_products_active_category ON products (category)            WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_products_active_brand    ON products (brand)               WHERE is_active;

-- Substring search (LIKE '%q%') on name/brand/category via trigram GIN, so it does not seq-scan.
-- Skipped (not failed) if the DB user may not create the extension (some managed Postgres tiers).
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_trgm;
    CREATE INDEX IF NOT EXISTS idx_products_name_trgm     ON products USING gin (lower(name)     gin_trgm_ops);
    CREATE INDEX IF NOT EXISTS idx_products_brand_trgm    ON products USING gin (lower(brand)    gin_trgm_ops);
    CREATE INDEX IF NOT EXISTS idx_products_category_trgm ON products USING gin (lower(category) gin_trgm_ops);
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_trgm search indexes skipped: %', SQLERRM;
END $$;
