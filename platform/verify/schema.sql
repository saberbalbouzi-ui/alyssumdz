-- SABYOR Verify — نطاق بيانات مستقل (بادئة vf_). لا يشارك أي جدول مع منصة الـAPI أو منتج آخر.
-- المبالغ: أعداد صحيحة بالسنتيم. الأوقات: epoch ثوانٍ.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS vf_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS vf_settings (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS vf_plans (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, monthly_price_minor INTEGER NOT NULL DEFAULT 0, ops_limit INTEGER NOT NULL,   -- ops_limit: عمليات (جلسات دفع) في الفترة؛ 0 = بلا حد
  ccp_allowed INTEGER NOT NULL DEFAULT 1, sms_layer_allowed INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS vf_merchants (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  mode TEXT NOT NULL DEFAULT 'standalone' CHECK (mode IN ('standalone','integrated')), plan_id TEXT REFERENCES vf_plans(id),
  sms_layer INTEGER NOT NULL DEFAULT 0, ops_limit_override INTEGER, settings TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL,
  entitled INTEGER NOT NULL DEFAULT 1, synced_at INTEGER NOT NULL DEFAULT 0);   -- entitled/synced_at: يُضبطان من SABYOR (الوضع المتكامل) فقط

CREATE TABLE IF NOT EXISTS vf_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT, merchant_id INTEGER REFERENCES vf_merchants(id), email TEXT NOT NULL UNIQUE,
  pw_salt TEXT NOT NULL, pw_hash TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('merchant','admin')), status TEXT NOT NULL DEFAULT 'active',
  failed_logins INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, last_login INTEGER);
CREATE TABLE IF NOT EXISTS vf_identity_links (provider TEXT NOT NULL, external_id TEXT NOT NULL, merchant_id INTEGER NOT NULL REFERENCES vf_merchants(id), created_at INTEGER NOT NULL, PRIMARY KEY (provider, external_id));
CREATE TABLE IF NOT EXISTS vf_sessions (
  sid_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES vf_users(id), csrf_hash TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, ip_hash TEXT);
CREATE TABLE IF NOT EXISTS vf_api_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT, merchant_id INTEGER NOT NULL REFERENCES vf_merchants(id), key_hash TEXT NOT NULL UNIQUE, prefix TEXT NOT NULL,
  scopes TEXT NOT NULL DEFAULT '["payments:write","payments:read"]', label TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, revoked_at INTEGER, last_used INTEGER);

CREATE TABLE IF NOT EXISTS vf_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, merchant_id INTEGER NOT NULL REFERENCES vf_merchants(id), type TEXT NOT NULL CHECK (type IN ('rip','ccp')),
  label TEXT NOT NULL DEFAULT '', rip TEXT, ccp_number TEXT, ccp_key TEXT, holder_name TEXT NOT NULL DEFAULT '', is_default INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS vf_accounts_m ON vf_accounts (merchant_id, type);

-- جلسة الدفع/الطلب: لقطة بيانات المستفيد تُجمَّد عند الإنشاء ولا تُكشف قبل DEAL_MATCHED
CREATE TABLE IF NOT EXISTS vf_orders (
  id TEXT PRIMARY KEY, merchant_id INTEGER NOT NULL REFERENCES vf_merchants(id), external_ref TEXT, title TEXT NOT NULL, buyer_label TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'other',
  description TEXT NOT NULL DEFAULT '', amount_minor INTEGER NOT NULL CHECK (amount_minor > 0), currency TEXT NOT NULL DEFAULT 'DZD' CHECK (currency = 'DZD'), methods TEXT NOT NULL DEFAULT '["baridimob","ccp"]',
  method TEXT CHECK (method IN ('baridimob','ccp')), state TEXT NOT NULL DEFAULT 'CREATED', seq INTEGER NOT NULL DEFAULT 0, state_reason TEXT,
  pay_token_hash TEXT NOT NULL UNIQUE, mail_token TEXT UNIQUE, ccp_code TEXT, rip_snapshot TEXT, ccp_snapshot TEXT, holder_name TEXT,
  buyer_name TEXT, buyer_name_latin TEXT, buyer_name_src TEXT CHECK (buyer_name_src IN ('merchant','google','declared')),
  risk_level TEXT NOT NULL DEFAULT 'low', risk_score INTEGER NOT NULL DEFAULT 0, buyer_phone_hash TEXT, buyer_phone_last2 TEXT, google_sub_hash TEXT, device_fp_hash TEXT, otp_done INTEGER NOT NULL DEFAULT 0,
  challenge_attempts INTEGER NOT NULL DEFAULT 0, proof_attempts INTEGER NOT NULL DEFAULT 0, return_url TEXT, metadata TEXT NOT NULL DEFAULT '{}',
  session_expires_at INTEGER NOT NULL, proof_deadline INTEGER, proof_level TEXT, txid_hash TEXT, transfer_at INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, identity_at INTEGER, matched_at INTEGER, pending_at INTEGER, proof_at INTEGER, confirmed_at INTEGER, settled_at INTEGER, seller_ack_at INTEGER, seller_ack_by TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS vf_orders_ext ON vf_orders (merchant_id, external_ref) WHERE external_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS vf_orders_m ON vf_orders (merchant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS vf_orders_state ON vf_orders (state, session_expires_at);
-- رمز CCP فريد ضمن الطلبات المفتوحة للتاجر نفسه
CREATE UNIQUE INDEX IF NOT EXISTS vf_orders_ccp_open ON vf_orders (merchant_id, ccp_code) WHERE ccp_code IS NOT NULL AND state IN ('PAYMENT_PENDING','PROOF_RECEIVED','VERIFYING','REVIEW_REQUIRED');

CREATE TABLE IF NOT EXISTS vf_order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES vf_orders(id), at INTEGER NOT NULL, from_state TEXT, to_state TEXT NOT NULL, reason TEXT, source TEXT NOT NULL, detail TEXT);
CREATE INDEX IF NOT EXISTS vf_order_events_o ON vf_order_events (order_id, id);

CREATE TABLE IF NOT EXISTS vf_challenges (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES vf_orders(id), attempt INTEGER NOT NULL, options TEXT NOT NULL, correct_id TEXT NOT NULL,
  answered_id TEXT, correct INTEGER, created_at INTEGER NOT NULL, answered_at INTEGER, UNIQUE (order_id, attempt));
CREATE TABLE IF NOT EXISTS vf_otps (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES vf_orders(id), phone_hash TEXT NOT NULL, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0, verified_at INTEGER, phone_enc TEXT, created_at INTEGER NOT NULL);

-- أدلة التحقق (بريد/وصل). raw_excerpt لا يُحفظ إلا للحالات المحالة للمراجعة، ويُحذف بسياسة الاحتفاظ.
CREATE TABLE IF NOT EXISTS vf_proofs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES vf_orders(id), kind TEXT NOT NULL CHECK (kind IN ('email','ccp_image')), received_at INTEGER NOT NULL,
  verdict TEXT NOT NULL, technical_status TEXT, reasons TEXT NOT NULL DEFAULT '[]', fields TEXT NOT NULL DEFAULT '{}', evidence TEXT NOT NULL DEFAULT '{}', raw_sha TEXT, raw_excerpt TEXT, image_key TEXT, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS vf_proofs_o ON vf_proofs (order_id, id);

-- القيود الفريدة: كل معرف معاملة/وصل يُستهلك مرة واحدة عالمياً
CREATE TABLE IF NOT EXISTS vf_txids (txid_hash TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES vf_orders(id), merchant_id INTEGER NOT NULL, source TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS vf_txids_order ON vf_txids (order_id);
CREATE TABLE IF NOT EXISTS vf_receipts (sha256 TEXT PRIMARY KEY, fingerprint TEXT, order_id TEXT NOT NULL REFERENCES vf_orders(id), created_at INTEGER NOT NULL, phash TEXT);
-- بصمة إدراكية (64 بت) مقسّمة إلى 8 نطاقات × 8 بت للبحث عن الصور شبه المطابقة (مبدأ الحمامة: فارق ≤7 بتات ⇒ نطاق واحد متطابق على الأقل)
CREATE TABLE IF NOT EXISTS vf_ccp_phash_band (band INTEGER NOT NULL, val INTEGER NOT NULL, phash TEXT NOT NULL, order_id TEXT NOT NULL REFERENCES vf_orders(id), merchant_id INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS vf_ccp_phash_band_k ON vf_ccp_phash_band (band, val);
CREATE UNIQUE INDEX IF NOT EXISTS vf_receipts_fp ON vf_receipts (fingerprint) WHERE fingerprint IS NOT NULL;
CREATE TABLE IF NOT EXISTS vf_mail_seen (raw_sha TEXT PRIMARY KEY, token_hash TEXT, received_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS vf_mail_orphans (id INTEGER PRIMARY KEY AUTOINCREMENT, token_hash TEXT, reason TEXT NOT NULL, received_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS vf_reuse_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, txid_hash TEXT, order_id TEXT, original_order_id TEXT, merchant_id INTEGER, detail TEXT);
CREATE TABLE IF NOT EXISTS vf_fraud_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, order_id TEXT, merchant_id INTEGER, kind TEXT NOT NULL, severity TEXT NOT NULL DEFAULT 'info', detail TEXT);
CREATE INDEX IF NOT EXISTS vf_fraud_events_at ON vf_fraud_events (at DESC);

-- قائمة المخاطر: ليست حظراً مطلقاً؛ لكل إدخال مصدر وتاريخ وانتهاء ومسار اعتراض
CREATE TABLE IF NOT EXISTS vf_risk_list (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL CHECK (kind IN ('phone','device','google')), value_hash TEXT NOT NULL, severity TEXT NOT NULL CHECK (severity IN ('watch','block')),
  source TEXT NOT NULL, reason TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','lifted')),
  appeal_status TEXT NOT NULL DEFAULT 'none' CHECK (appeal_status IN ('none','open','accepted','rejected')));
CREATE INDEX IF NOT EXISTS vf_risk_lookup ON vf_risk_list (kind, value_hash, status);
CREATE TABLE IF NOT EXISTS vf_appeals (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT, risk_id INTEGER, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL, resolved_by TEXT, resolved_at INTEGER, resolution TEXT);
CREATE TABLE IF NOT EXISTS vf_buyer_obs (               -- ملاحظات المخاطر (مجزّأة بمفتاح خادمي، تُحذف بعد 30 يوماً)
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, value_hash TEXT NOT NULL, order_id TEXT NOT NULL, merchant_id INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS vf_buyer_obs_k ON vf_buyer_obs (kind, value_hash, at);

-- طبقة ECCP الاختيارية
CREATE TABLE IF NOT EXISTS vf_devices (
  id TEXT PRIMARY KEY, merchant_id INTEGER NOT NULL REFERENCES vf_merchants(id), name TEXT NOT NULL, secret_enc TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  paired_at INTEGER NOT NULL, last_seen INTEGER, app_version TEXT, revoked_at INTEGER);
CREATE TABLE IF NOT EXISTS vf_pairing_codes (code_hash TEXT PRIMARY KEY, merchant_id INTEGER NOT NULL REFERENCES vf_merchants(id), expires_at INTEGER NOT NULL, used_at INTEGER);
CREATE TABLE IF NOT EXISTS vf_device_nonces (device_id TEXT NOT NULL, nonce TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (device_id, nonce));
CREATE TABLE IF NOT EXISTS vf_sms_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, merchant_id INTEGER NOT NULL, device_id TEXT NOT NULL, event_id TEXT NOT NULL, amount_minor INTEGER NOT NULL, sms_at INTEGER NOT NULL, received_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','matched','ambiguous','unmatched','resolved')), order_id TEXT, candidates TEXT NOT NULL DEFAULT '[]', UNIQUE (device_id, event_id));
CREATE UNIQUE INDEX IF NOT EXISTS vf_sms_order ON vf_sms_events (order_id) WHERE order_id IS NOT NULL AND status IN ('matched','resolved');

-- الاشتراكات والاستهلاك
CREATE TABLE IF NOT EXISTS vf_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, merchant_id INTEGER NOT NULL REFERENCES vf_merchants(id), plan_id TEXT NOT NULL REFERENCES vf_plans(id), period_start INTEGER NOT NULL, period_end INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active');
CREATE TABLE IF NOT EXISTS vf_usage (id INTEGER PRIMARY KEY AUTOINCREMENT, merchant_id INTEGER NOT NULL, order_id TEXT NOT NULL UNIQUE, period_start INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS vf_usage_m ON vf_usage (merchant_id, period_start);

-- Webhooks الصادرة (Outbox) والمفاتيح
CREATE TABLE IF NOT EXISTS vf_webhooks (merchant_id INTEGER PRIMARY KEY REFERENCES vf_merchants(id), url TEXT NOT NULL, secret_enc TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS vf_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT, merchant_id INTEGER NOT NULL, event_id TEXT NOT NULL UNIQUE, type TEXT NOT NULL, payload TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sent','dead')),
  attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL, last_error TEXT, created_at INTEGER NOT NULL, sent_at INTEGER);
CREATE INDEX IF NOT EXISTS vf_outbox_due ON vf_outbox (state, next_at);

CREATE TABLE IF NOT EXISTS vf_idem (merchant_id INTEGER NOT NULL, k TEXT NOT NULL, req_hash TEXT NOT NULL, response TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (merchant_id, k));
CREATE TABLE IF NOT EXISTS vf_rate (k TEXT NOT NULL, t INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS vf_rate_k ON vf_rate (k, t);

-- سجل التدقيق: إلحاقي فقط (لا تعديل ولا حذف إلا بعد 3 سنوات بسياسة الاحتفاظ)
CREATE TABLE IF NOT EXISTS vf_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT, detail TEXT);
CREATE TRIGGER IF NOT EXISTS vf_audit_no_update BEFORE UPDATE ON vf_audit BEGIN SELECT RAISE(ABORT, 'audit_immutable'); END;
CREATE TRIGGER IF NOT EXISTS vf_audit_no_delete BEFORE DELETE ON vf_audit WHEN OLD.at > CAST(strftime('%s','now') AS INTEGER) - 94608000 BEGIN SELECT RAISE(ABORT, 'audit_immutable'); END;
CREATE TRIGGER IF NOT EXISTS vf_events_no_update BEFORE UPDATE ON vf_order_events BEGIN SELECT RAISE(ABORT, 'events_immutable'); END;
CREATE TRIGGER IF NOT EXISTS vf_events_no_delete BEFORE DELETE ON vf_order_events BEGIN SELECT RAISE(ABORT, 'events_immutable'); END;

CREATE TABLE IF NOT EXISTS vf_sso_jti (jti TEXT PRIMARY KEY, exp INTEGER NOT NULL);
-- إثبات CCP الحي (انظر migrations/0003_ccp_live.sql)
CREATE TABLE IF NOT EXISTS vf_ccp_sessions (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES vf_orders(id), merchant_id INTEGER NOT NULL, code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'LIVE_PROOF_PENDING' CHECK (status IN ('LIVE_PROOF_PENDING','LIVE_PROOF_RECEIVED','LIVE_PROOF_ANALYZING','LIVE_PROOF_VERIFIED','RECAPTURE_REQUIRED','REVIEW_REQUIRED','REJECTED_TAMPERING','REJECTED_MISMATCH','REJECTED_THIRD_PARTY','REJECTED_DUPLICATE','EXPIRED')),
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, stream_id TEXT, device_label TEXT, device_risk TEXT, result TEXT, ended_reason TEXT, analyzing_at INTEGER, updated_at INTEGER NOT NULL);
-- الرمز فريد على كل الجلسات غير المنتهية: يُحرَق بمجرد استعماله (تحقق/مراجعة/إعادة تصوير/رفض) ولا يُعاد إصداره؛ يتحرر فقط إن انتهت صلاحيته دون إطارات
CREATE UNIQUE INDEX IF NOT EXISTS vf_ccp_sess_code ON vf_ccp_sessions (code) WHERE status <> 'EXPIRED';
-- جلسة جارية واحدة لكل طلب (يمنع سباق ضغطتين على الزر)
CREATE UNIQUE INDEX IF NOT EXISTS vf_ccp_sess_open ON vf_ccp_sessions (order_id) WHERE status IN ('LIVE_PROOF_PENDING','LIVE_PROOF_RECEIVED','LIVE_PROOF_ANALYZING');
CREATE INDEX IF NOT EXISTS vf_ccp_sess_o ON vf_ccp_sessions (order_id, created_at);
CREATE TABLE IF NOT EXISTS vf_ccp_frames (
  session_id TEXT NOT NULL REFERENCES vf_ccp_sessions(id), idx INTEGER NOT NULL CHECK (idx BETWEEN 1 AND 3), kind TEXT NOT NULL CHECK (kind IN ('full','angle','detail')),
  offset_ms INTEGER NOT NULL, client_at INTEGER, received_at INTEGER NOT NULL, sha256 TEXT NOT NULL, bytes INTEGER NOT NULL, width INTEGER, height INTEGER, quality TEXT NOT NULL DEFAULT '{}', image_key TEXT,
  PRIMARY KEY (session_id, idx));
CREATE INDEX IF NOT EXISTS vf_ccp_frames_sha ON vf_ccp_frames (sha256);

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
