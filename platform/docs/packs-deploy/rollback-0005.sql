-- تراجع ترحيل 0005 (Product Packs): يحذف الجداول الستة وحدها بترتيب يحترم قيود المفاتيح الأجنبية (الأبناء قبل الآباء). D1 تفرض المفاتيح الأجنبية.
-- لا يُنفَّذ إلا بعد التحقق من أن pk_purchases فارغ (انظر RUNBOOK.md §6) — وإلا يضيع سجل الاستحقاق بينما الرصيد مخصوم في wl_tx.
-- حذف الجدول يحذف فهارسه الأربعة تلقائياً. لا يمسّ أي جدول آخر ولا pf_meta.
DROP TABLE IF EXISTS pk_entitlement_log;
DROP TABLE IF EXISTS pk_purchases;
DROP TABLE IF EXISTS pk_pack_versions;
DROP TABLE IF EXISTS pk_packs;
DROP TABLE IF EXISTS pk_study_versions;
DROP TABLE IF EXISTS pk_studies;
