-- SABYOR Verify — إثبات CCP الحي (رمز حي 5 دقائق + ثلاثة إطارات من MediaStream واحد) وإقرار التاجر. لم يُطبَّق على أي قاعدة حيّة؛ يُطبَّق يدوياً بعد موافقة المالك.
ALTER TABLE vf_orders ADD COLUMN seller_ack_at INTEGER;
ALTER TABLE vf_orders ADD COLUMN seller_ack_by TEXT;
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
