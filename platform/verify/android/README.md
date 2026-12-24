# SABYOR Verify — تطبيق أندرويد للتاجر (طبقة اختيارية)

> **حالة التحقق (مهم):** لم تُبنَ حزمة APK ولم يُشغَّل التطبيق على جهاز أو محاكٍ في بيئة التطوير هذه (لا يوجد Android SDK). المنطق النقي (`core`) فقط جُمِّع واختُبر على JVM (انظر «الاختبارات»). طبقة Android (واجهة، خدمة المستمع، WorkManager، التخزين المشفّر) **مكتوبة ولم تُجمَّع**؛ توقّع أخطاء بناء صغيرة عند أول `assembleDebug`.

## ما هو؟
تطبيق اختياري لتاجر مشترك في إشعارات ECCP. يقرأ **إشعارات** رسائل «تم قيد حسابكم بـ …» من تطبيق الرسائل، ويرسل للخادم **ثلاثة حقول فقط** (`amount_minor`, `sms_at`, `eid`) ليضيف الخادم تأكيد وصول المال كطبقة ثانية. التحقق الأساسي لا يحتاجه.

## البنية
```
app/src/main/kotlin/com/sabyor/verify/
  core/   ← كلاسات نقية بلا android.* (تُختبر على JVM)
    AmountParser          تحليل «1 500,00 DA» / «1.500,00 DZD» / ١٥٠٠ دج → سنتيم
    NotificationFilter    بوابة: حزمة رسائل ← مرسل ← نص إيداع
    RequestSigner         HMAC-SHA256 للترويسات الأربع
    EventFactory / Json   eid حتمي + أجسام JSON بايتاتها ثابتة
    EventQueue            واجهة + SnapshotEventQueue/InMemoryEventQueue
  app/    ← طبقة أندرويد
    VerifyNotificationListener   NotificationListenerService (لا READ_SMS)
    ApiClient (OkHttp, HTTPS فقط) · SecureStore (EncryptedSharedPreferences)
    EncryptedFileQueueStore · Workers (إرسال + نبضة كل 15 دقيقة) · MainActivity (عربي RTL)
```
التدفق: إشعار ← `NotificationFilter` (يتجاهل كل شيء غير مطابق فوراً) ← `EventFactory` ← طابور مشفّر ← `SendEventsWorker` (WorkManager، backoff أسّي) ← `POST /v1/device/events` موقّع.

## ماذا يعني إذن «الوصول إلى الإشعارات»؟
النظام يسلّم التطبيق **كل** إشعار يصل. التطبيق يفحص الحزمة والعنوان والنص لحظياً في الذاكرة ويتجاهل غير المطابق دون تخزين أو إرسال أو تسجيل (لا توجد نداءات `Log` في الكود). لا يُطلب `READ_SMS`/`RECEIVE_SMS`. تُشرح هذه النقطة للمستخدم في شاشة البدء، ولا يُفتح إعداد النظام قبل تفعيل مفتاح الموافقة.

## البناء
المتطلبات: JDK 17، Android SDK 34 (`ANDROID_HOME`)، Gradle ≥ 8.7 (لا يُرفق wrapper؛ ولّده بـ `gradle wrapper --gradle-version 8.9`).
```
cd platform/verify/android
./gradlew assembleDebug                               # الخادم الافتراضي https://verify.sabyor.com
./gradlew assembleDebug -PverifyBaseUrl=https://dev.example.com
./gradlew testDebugUnitTest                           # اختبارات JUnit
```
`verifyBaseUrl` يجب أن يبدأ بـ `https://` (يفشل البناء وإلا). النص الصريح (cleartext) مرفوض في `network_security_config` وفي OkHttp (`ConnectionSpec.MODERN_TLS`).

## الاختبار على خادم تطوير
1. شغّل خادم Verify محلياً خلف HTTPS (مثلاً نفق/وكيل بشهادة صالحة، أو شهادة CA محلية تُثبَّتها على الهاتف كـ«شهادة مستخدم»؛ نسخ `debug` فقط تثق بها عبر `debug-overrides`).
2. ابنِ بـ `-PverifyBaseUrl=https://<مضيف-التطوير>`.
3. من لوحة التاجر: «الأجهزة» ← «رمز ربط جديد»؛ اكتب الرمز في التطبيق.
4. فعّل «الوصول إلى الإشعارات» للتطبيق، ثم أرسل لنفسك رسالة تجريبية من مرسل عنوانه `ECCP` (مثلاً عبر `adb emu sms send ECCP "Votre compte a été crédité de 1 500,00 DA"` على المحاكي).
5. راقب في لوحة التاجر `GET /v1/merchant/sms-events`.
التحقق المستقل من منطق التحليل/التوقيع بلا أندرويد: `node tools/verify-vectors.mjs`.

## الاختبارات
- `app/src/test/kotlin/.../core/*Test.kt` — JUnit 4 (التوقيع بمتجه الخادم، eid، المبالغ بالفرنسية/العربية/الهندية، الفلترة، الطابور).
- `tools/verify-vectors.mjs` — تنفيذ Node مستقل لنفس القواعد والمتجهات (`docs/SIGNING-VECTOR.md`).

## قيود معروفة
- **صيغ الإشعارات تختلف** بين تطبيقات الرسائل والشركات (Samsung/Xiaomi/Google Messages…). قائمة الحزم المعروفة + استدلال على الاسم قد لا تغطي كل الأجهزة.
- **نصوص ECCP الحقيقية لم تُؤكَّد.** أنماط الإيداع (`crédit…`, `إيداع…`) افتراضات متحفّظة ويجب مطابقتها مع رسائل حقيقية وضبط `sender_patterns`/`body_hints` من الخادم.
- **توفير البطارية:** قد توقف الشركات (Xiaomi، Huawei، Oppo، Samsung) الخدمة الخلفية. من التطبيق: «استثناء التطبيق من توفير البطارية»، وفي بعض الأجهزة فعّل «التشغيل التلقائي» و«قفل التطبيق في الذاكرة الحديثة». عند إعادة تشغيل الهاتف يعيد النظام ربط المستمع تلقائياً إن بقي الإذن. النبضة كل 15 دقيقة تُظهر الانقطاع في اللوحة.
- ملخّصات مجموعات الإشعارات تُتجاهل؛ إشعاران مختلفان بالمبلغ نفسه يُرسلان حدثين (يُزيل الخادم التكرار بـ `eid` فقط).
- `eid` مبني على مفتاح الإشعار + `Notification.when` (ثابت عند إعادة النشر) وليس `postTime` الذي يتغير عند التحديث.
- طلب `GET /v1/device/config` يُوقَّع بجسم فارغ (`sha256("")`)؛ افتراض يجب تأكيده من الخادم. وكذلك سلوك `min_app_version` (يُفهم كرقم versionCode).
- سقف الطابور 200 حدث، وعمر الحدث 7 أيام، و5 محاولات رفض (4xx) ثم يُهمل. أخطاء الشبكة/5xx لا تُحتسب.
- `security-crypto:1.1.0-alpha06` نسخة ألفا (المستقرة 1.0.0 تفتقد `MasterKey`).

## English build notes
Kotlin single-module app, minSdk 26 / targetSdk 34, no Google Play Services. Needs JDK 17, Android SDK 34, Gradle >= 8.7 (wrapper not committed: `gradle wrapper`). Base URL is a `BuildConfig` field set by `-PverifyBaseUrl=https://…` (https enforced at build and run time). Pure logic lives in `com.sabyor.verify.core` (no `android.*` imports) and is covered by JUnit tests; `tools/verify-vectors.mjs` cross-checks parsing and signing independently. **The Android layer has not been compiled or run in the authoring environment.**
