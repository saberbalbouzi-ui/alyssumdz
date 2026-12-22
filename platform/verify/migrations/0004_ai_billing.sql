-- SABYOR Verify: قياس استدعاءات Gemini وسجل الخصم الأحادي. لا يُطبَّق على قاعدة حيّة إلا بإذن مستقل.
-- vf_ai_usage: صف لكل استدعاء فعلي (حجز قبل الإرسال، ثم تسوية بما أعاده المزوّد). القيم الفارغة تعني «لم يُبلَّغ»، لا تُستبدل بتقديرات.
CREATE TABLE IF NOT EXISTS vf_ai_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application TEXT NOT NULL DEFAULT 'sabyor_verify', feature TEXT NOT NULL DEFAULT 'ccp_receipt_analysis',
  model_id TEXT NOT NULL, request_id TEXT NOT NULL UNIQUE, order_id TEXT NOT NULL, merchant_id INTEGER NOT NULL,
  attempt_number INTEGER NOT NULL,
  input_tokens INTEGER, output_tokens INTEGER, token_source TEXT NOT NULL DEFAULT 'pending' CHECK (token_source IN ('pending','provider','unreported')),
  provider_cost_usd REAL, exchange_rate REAL NOT NULL, provider_cost_dzd REAL,
  merchant_charge REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'started' CHECK (status IN ('started','ok','failed')), error TEXT, latency_ms INTEGER, created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS vf_ai_usage_attempt ON vf_ai_usage (order_id, attempt_number);   -- سقف الاستدعاءات ذرّي: لا يتجاوز رقم المحاولة السقف ولا يتكرر
CREATE INDEX IF NOT EXISTS vf_ai_usage_time ON vf_ai_usage (created_at);
-- vf_charges: خصم واحد لكل طلب عند RECEIPT_VERIFIED؛ يُكتب في معاملة الانتقال نفسها، والفريد على order_id يمنع التكرار عند أي إعادة.
CREATE TABLE IF NOT EXISTS vf_charges (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL UNIQUE, merchant_id INTEGER NOT NULL, feature TEXT NOT NULL DEFAULT 'ccp_receipt_verified',
  units INTEGER NOT NULL DEFAULT 1 CHECK (units = 1), status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','posted','local','failed')),
  attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0, last_error TEXT, created_at INTEGER NOT NULL, posted_at INTEGER);
CREATE INDEX IF NOT EXISTS vf_charges_due ON vf_charges (status, next_at);
