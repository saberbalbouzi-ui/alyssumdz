# نموذج أولي (غير موصول) — استخراج `kind` تلقائياً في `publish-site.yml`

ملفان للمراجعة فقط، **لا يستدعيهما أي workflow ولا CI**: `resolve-site-kind.py` (المنطق + استدعاء REST) و`test-resolve.py` (37 فحصاً بلا شبكة).
التشغيل: `python3 test-resolve.py`. التفاصيل والتصميم والقرارات المعلّقة: `../../PUBLISH-SITE-KIND-FROM-TICKET-PROPOSAL.md`.
عند اعتماد التنفيذ يُنقلان إلى `platform/tools/` و`scripts/` بقرار منفصل.
