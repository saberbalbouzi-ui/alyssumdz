-- api/index.php:77
ALTER TABLE orders ADD COLUMN ip_hash TEXT;
CREATE INDEX IF NOT EXISTS orders_ip ON orders(ip_hash, created_at);
