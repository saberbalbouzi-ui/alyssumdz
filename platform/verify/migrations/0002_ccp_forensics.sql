-- SABYOR Verify — محرك CCP الجنائي: اسم صاحب الطلب + بصمات إدراكية. لم يُطبَّق على أي قاعدة حيّة؛ يُطبَّق يدوياً بعد موافقة مستقلة.
ALTER TABLE vf_orders ADD COLUMN buyer_name TEXT;
ALTER TABLE vf_orders ADD COLUMN buyer_name_latin TEXT;
ALTER TABLE vf_orders ADD COLUMN buyer_name_src TEXT CHECK (buyer_name_src IN ('merchant','google','declared'));
ALTER TABLE vf_receipts ADD COLUMN phash TEXT;
CREATE TABLE IF NOT EXISTS vf_ccp_phash_band (band INTEGER NOT NULL, val INTEGER NOT NULL, phash TEXT NOT NULL, order_id TEXT NOT NULL REFERENCES vf_orders(id), merchant_id INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS vf_ccp_phash_band_k ON vf_ccp_phash_band (band, val);
