-- api/index.php:76
ALTER TABLE promo_codes ADD COLUMN kind TEXT;
ALTER TABLE promo_codes ADD COLUMN product TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS promo_kind_uq ON promo_codes(phone, kind) WHERE kind IS NOT NULL;
