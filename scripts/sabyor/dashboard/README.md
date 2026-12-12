# لوحة المدير العام — `sabyor.com/dashboard`

صفحة ثابتة (HTML + CSS + JS بلا مكتبات) يبنيها `core/dashboard.py` إلى `dashboard/index.html` و`assets/{css,js}/dashboard.*`.
مستقلة عن لوحة التاجر (`admin.html`): جلسة `sabyor_admin_session`، وبوابة دخول تتحقق من الخادم أن الحساب مدير منصة (`saas_stats` ترفض غيره). الحماية الحقيقية RLS + `is_saas_admin()` لا إخفاء الواجهة.

| القسم | المصدر الحقيقي | ما ينفَّذ فعلاً |
|---|---|---|
| الرئيسية | `saas_stats`, `saas_stats2` | أرقام مباشرة |
| التجار | `saas_customers` | إنشاء/تعديل (+ حدّ المواقع اليدوي عند تفعيل tenancy) |
| المواقع | `saas_sites` | إنشاء لتاجر، تعديل، تفعيل، نطاق، باقة، انتهاء اشتراك |
| الباقات والاشتراكات | `saas_plans` + `saas_sites.sub_ends_at` | إنشاء/تعديل/حذف باقة (سعر، حدّ المواقع، أرصدة…)، تمديد 30 يوماً |
| المحافظ | `saas_sites.ai_*_left`, RPC `saas_ai_topup` | أرصدة الذكاء لكل موقع + الشحن |
| الفوترة | تذاكر `billing` + تواريخ الاشتراك | إغلاق التذاكر، تمديد |
| API | `saas_sites.api_token`, RPC `saas_rotate_token` | إظهار/إخفاء، تدوير |
| الإشعارات | `saas_outbox` + دالة `saas-notify` | إعادة/تخطّي/حذف، «إرسال الآن» (يفشل صراحةً إن لم تُنشر الدالة) |
| الإعدادات | `saas_settings` | سياسة tenancy كحقول + بقية المفاتيح كـJSON |
| التدقيق | `saas_site_events` | عرض وفلترة + تشغيل `saas_tenant_lifecycle_run` |

**غير مدعوم بعد (مُعلَن في الواجهة):** المحفظة المالية (platform-admin غير مربوطة)، كيان الفواتير/المدفوعات، تدقيق تعديلات المدير المباشرة، إدارة قائمة المديرين (`saas_admins` مغلقة بـRLS وتُدار من SQL).

## المعاينة المحلية (لا اتصال بالإنتاج)
`bash scripts/sabyor/dashboard/preview/run.sh` يبني قاعدة PostgreSQL 16 من ملفات المستودع (schema + portal + portal-core + tenancy-core) في مجلد مؤقت، ويزرع بيانات اختبار (`preview/seed.sql`)، ويشغّل بوابة REST/GoTrue اختبارية (`shim.py` — **ليست PostgREST ولا Supabase الحي**) وخادماً ثابتاً على `:8766`.
بيانات الدخول العشوائية لكل تشغيل في `/tmp/sabyor-dash-preview/creds.txt`. الاختبار: `node scripts/sabyor/dashboard/preview/test-dashboard.js` (يتحقق من القاعدة مباشرة).
