---
name: alyssum-ecommerce-ops
description: منطق المتجر والتشغيل في أليسوم: الطلبات وتأكيدها وإرسالها لشركة التوصيل (ياليدين)، منع التكرار، رسوم التوصيل والبلديات، المخزون والتكلفة والمدفوعات والعملاء والأكواد. استعمله عند أي تعديل على الطلبات أو الشحن أو المخزون أو الحسابات المالية.
---
# التجارة والتشغيل

**الملفات:** `admin.html` (`Admin`: الطلبات/الشحن/المخزون/المالية)، `assets/js/api.js` (`API` بخلفيات php|sb|sheets)، `assets/js/app.js` (المتجر: `shipQuote`، السلة، الخصومات)، `admin-yalidine.js`، `admin-payments.js`، `admin-stockcheck.js`، `admin-manualorder.js`، `admin-orderedit.js`، `wilayas.js`.

## الطلبات والإرسال
- تأكيد الطلب (`confirmOrder` ← `afterManualStatus`) يرسل تلقائياً إذا `autoOpt("send")`. **كل إرسال يمرّ بـ`sendOrderToDelivery`** (قفل لكل طلب + سلسلة تتابع + علم بين النوافذ)، والطلب الذي له وسم `🚚شركة:تتبع` لا يُرسل ثانية (التكرار المقصود = «↩ تراجع» ثم إرسال). احفظ التتبع **بمعرّف الطلب لا بالفهرس** (`saveTracking`) لأن القائمة تُحدَّث أثناء الإرسال.
- سجلّ `alyssum_yd_sent` يربط الطرد باسم الزبون/هاتفه الحقيقيين (ياليدين تُقنِّع القائمة).
- ياليدين: `opening_decision:"accept", do_insurance:true` تُفرض (الوزن لا يُرسل)؛ رقم الطلب عندهم = العدد الكلي + 1. تعريفة الشركة: `labelRequest/parseLabel` للبوردرو، `listRequest/parseList` لقائمة الطرود. شركة جديدة تحتاج هذه الدوال في `DELIVERY_COMPANIES`.
- المسجَّل يُخفى من قائمة الطلبات إلا الجديد؛ سلة المهملات بدل الحذف؛ لا رجوع للخلف في الحالات (livree/annulee نهائيتان إلا إحياء الملغى من الشركة).

## الرسوم
- سعر الولاية (مناطق `SHIPPING` في wilayas.js أو أسعار الشركة الجالبة إن فُعّلت) + **إضافة البلدية** `sup` من `ship-co.json`. في المتجر `shipQuote`، وفي اللوحة `Admin.shipFeeFor` (الطلب اليدوي/التعديل) — أبقِ الاثنين متطابقين. الولايات 59–69 تُسعَّر بسعر الأم (`par`).

## المخزون والمالية
- الخصم عند التأكيد فقط (`syncStockForOrder`)، والجرد اليدوي يسبق؛ المخزون يُقرأ من `freshData()` لا من data.js المخزَّن. حدّث `StockCheck` عند تغيير حساب «خارج المخزون».
- التسوية: `AdminPayments.settle` (COD 0.75%، رسم الإرجاع 250، المرتجع يخسر الإرجاع فقط)؛ الأرباح لكل منتج في `#tab-finance`، التكلفة والوصفات في `#tab-costs`.

## معايرة حساب الشركة عند أول ربط (v1.89.158)
- أي شركة جديدة أو محوّل جديد: أضف `discover()` (قراءة فقط) في المحوّل PHP وJS، ومحاكيه يعرض نقاط القراءة بكتالوج بتهجئة مخالفة، ثم اختبر بـ`php scripts/test-calibration.php` وأعد اللقطة الذهبية (`gen-carrier-golden.php`). المحوّل يستهلك الملف عبر `profileCommune` و`status_overrides` فقط — لا منطق موازياً. التفاصيل في `platform/docs/carriers-reference.md` (قسم المعايرة).
- لم تُجرَّب على ياليدين حقيقي بعد؛ التجربة الحية بـ`scripts/calibrate-live.php` (قراءة فقط) بمفاتيح صالحة، ولا تنشئ طرداً حقيقياً دون إذن.

## حدود لا تُنسَ
- لم تُجرَّب إجراءات الشركات على حسابات حقيقية؛ اختبر بمحاكاة `courierFetch` وصرّح بذلك.
- لا تعدّل جدول `orders` في الإنتاج من الجلسة.

## مركز الاتصال والوسوم (v1.89.166)
- وسوم ملاحظة الطلب للاتصال: `📞1..3` غير متاح، `⏰لاحقاً`، `📅YYYY-MM-DD` (مؤجَّل لغد: `Admin.postponeOrder`/`callDue`)، `📵خطأ`، `🏠✔|🏠⏳ «نص»` (عنوان معدَّل: `setAddrFix/addrFix`؛ ⏳ = دوّنته مؤكِّدة بلا `orders.edit` فيُمنع الإرسال التلقائي ويطلب الإرسال اليدوي مراجعة). `_call_marks` (SQL) و`callMarks` (PHP) يجب أن يعرفا كل وسم جديد وإلا لا يُسجَّل في التدقيق.
- طابور `CallCenter.queue()`: المؤجَّل لتاريخ لم يحلّ خارج الطابور، والحال موعده في المقدمة. تفصيل الأداء في `AdminRoles.summarize` (try1..3/later/tomorrow/wrong/addr). وسم اتصال جديد = أضفه للثلاثة (SQL، PHP، summarize) مع اختبار.
- (v1.89.167) وسما `🔒<هوية>#<دقيقة>` (قفل ناعم، ينتهي بعد 10 د) و`❌سبب:<مفتاح>` (سبب الإلغاء، يُكتب قبل تغيير الحالة فيدخل حدث `order.status.reason`). الأداء: RPC `audit_perf` / PHP `team.perf` (زمن أول استجابة، اليوم، الأسباب، الهدف `callgoal`). أي وسم جديد يؤثر في المسح (`confirmOrder`/`setAttempt`/`setCallMark`/`postponeOrder`) أضفه لتعابيرها النمطية.
- (v1.89.168) `callgoal` = {daily, rate, alertMin, per, assign{on,weights,overflow}}؛ الإسناد المسبق `AdminRoles.assigneeOf` (تجزئة ثابتة بالأوزان) ويفلتر `CallCenter.queue()`؛ تنبيه التأخر `Admin.overdueList/overdueAlert`. أي ميزة طابور جديدة تمرّ بـ`queue()` فقط كي تبقى القاعدة موحّدة.
- (v1.89.169) أولوية شركة الطلب في `orderCompanyKey`: تتبع مسجَّل ← `p.shipCo` الصريح ← `AdminDispatch.route` (توجيه المنطقة/الأداء) ← الافتراضية. أي طريق إرسال جديد يمرّ بـ`orderCompanyKey` وإلا تجاوز التوجيه. بوردرو الشركات: ما تُرجعه الشركة لحظة الإنشاء يُحفظ بـ`cacheLabel`، والبقية `labelRequest` وإلا وصل `AdminOrderDocs.waybill` بباركود. شركة جديدة تحتاج `labelRequest/parseLabel` لتظهر بوردرو أصلية.
- (v1.89.170) كل إخفاق في `_sendOrderToDelivery` يمرّ بـ`fail(kind,…)`: `area|input|reject` تُعاد توجيهها لشركة بديلة (`_sendWithFallback`)، و`amb` لا (احتمال وجود طرد). إخفاق جديد = صنّفه بعناية: لا تضع `area/input/reject` إلا إن كان الطرد لم يُنشأ قطعاً.
- (v1.89.171) «الربح الحقيقي» (`AdminProfit`): الصافي = `K.real + K.adTotal` (الربح قبل الإعلان من `computeFinance`) − إنفاق الإعلانات الفعلي من منصة API (`/v1/ads/spend` مضروب بسعر الصرف الذي يحدده التاجر) إن وُجد وإلا تقدير الإعلان − الثابت الشهري × أيام/30. أي بند تكلفة جديد في `computeFinance` أضفه أيضاً إلى `K.parts` وإلا اختلّ الشلال. نسب الطلب للحملة بالاسم المطبَّع بين `extra["📣 الحملة"]` واسم الحملة في المنصة.
- (v1.89.172) وسم المخزون على الطلب `📦` أو `📦@<مستودع>` — لا تستعمل `/📦/` وحدها لأن `📦livree:` وسم تسليم؛ استعمل `AdminWh.tagOf/TAG_RE_G`. الإعادة إلى المخزون عند `echec` تمرّ بـ`holdReturn(returnPhase(o))` (لا تعود العلب قبل «Retourné au vendeur» إلا بسياسة «فوراً»)؛ أي مسار جديد يغيّر المخزون يستعمل `moveStock(o,dir,wh)` ليصحّ توزيع المستودعات. حالات شركة جديدة: أضف تعابير مرحلتها إلى `AdminWh.returnPhase` و`retPhase` في الـwebhook معاً.
- (v1.89.173) أي شركة توصيل جديدة تحتاج `pingRequest(cfg)` (قراءة فقط) ليعمل الفحص الاستباقي للمفاتيح؛ وأي استدعاء للشركة يعالج الفشل عبر `Admin.coHttpErr(co,key,r)` لا `throw new Error("رد الشركة "+status)`، كي يظهر شريط «مفاتيح مرفوضة» ولا تتكرر المحاولات على كل طرد.
- (v1.89.233) webhook PHP يكتب `🔁<مرحلة>` أيضاً (`ydRetPhase` في api/index.php؛ أبقِه مطابقاً لـ`retPhase` في yalidine-webhook وAdminWh.returnPhase، اختبار `scripts/test-webhook-php.php`). حدّ أدنى لكل مستودع `cfg.min` و`AdminWh.lowCells`. الإرجاع الفعلي للمخزون يتم من اللوحة فقط.
- (v1.89.240) كل طلب من عرض يحمل `extra["🆔 قاعدة العرض"]=<id القاعدة>` (app.js/upsell.js) ← `AdminUpsell.ruleStats` يحسب لكل قاعدة طلبات/إيراد/ربح (من `Admin.orderLines` و`fin.costs`، المُلغى والفاشل خارج، 30 يوماً)؛ `mergeable()` تغذي بطاقة الرئيسية `data-go=merge`؛ وفي `AdminPack` ماسح (`onScan/findRow/normScan`، كاميرا BarcodeDetector). اختبار: `scripts/test-upsell-follow.js`.
- (v1.89.239) العروض الإضافية: `assets/js/upsell.js` (Order Bump في صفحة المنتج/السلة + Upsell بعد الشراء في `Thanks.show`) تقرؤها من `assets/data/upsell.json`؛ لوحة `admin-upsell.js` (قواعد + إحصاء + **دمج الطلب المرتبط** عبر وسم `extra["🧺 مجموعة"]` للطلبين الجديدين غير المرسَلين فقط). دور `warehouse` (صلاحية `pack`) يقرأ دالة `pack_orders` لا جدول الطلبات؛ وسم التجهيز `🧰@<تاريخ>` في ملاحظة الطلب (لا يتعارض مع `📦` للمخزون). اختبارات: test-upsell، test-upsell-admin، test-roles*.
- (v1.89.820) أي شركة جديدة: عند التفعيل `onboardCompany` ← `calibrateCompany` (إن كان لها `wilayasRequest`، وللقوائم الموحّدة `listWilayas`/`listCommunes`) ثم `diagnoseCompany` (صفوف {label,ok,detail,fix}) وبطاقة `showDiagnosis` مع «نسخ تقرير للدعم» (بلا مفاتيح) وزر «🩺 فحص الشركة». أضف `ownTariff:true` إن كانت تعريفتها كاملة من الشركة (لا إضافات بلديات ياليدين). الأخطاء تُترجم بـ`diagFix` (لا مصطلحات تقنية في الواجهة).
- (v1.89.836) أولوية الشركة في `orderCompanyKey`: وسم «تحويل» يدوي `🏢<شركة>` ← شركة المنتج (`shipCo`) ← التوجيه الذكي `AdminDispatch.route` ← الافتراضية. «🔀 تحويل» (`moveOrderTo`/`moveSelHtml`) قبل الإرسال فقط: يضع/ينزع الوسم بلا اتصال بأي شركة، ويظهر في شرائح الطلبات؛ الوسم مخفيّ من معاينة الملاحظة. بعد الإرسال: «↩ التراجع عن الإرسال» ثم إرسال. لا قائمة «إرسال عبر شركة أخرى» (أُزيلت v1.89.835).

- طرود الشركات غير ياليدين: بطاقة `#cop-card` موحّدة (`AdminCoP.draw` + `Admin.renderCoCard/coRows/coAct`)؛ عند إضافة شركة تُغذّى تلقائياً من `batchTrackRequest` أو طلباتنا المرتبطة. البوردرو الرسمي بـ`labelRequest` (+`labelDirect` لملف PDF مباشر، `labelHtml` لملف HTML) — لا تخترع وصلاً.
- (v1.89.896) **تسعير الشركات:** الشركة التي تحسب التوصيل بنفسها وتضيفه فوق `price` (ياليدين، WeCan) يُخصم من مجموع الزبون **رسمها هي** `Admin.carrierFee(key, order)` (تعريفتها المحفوظة بلا نقص `adj` وبلا إضافات ياليدين لشركات `ownTariff`) لا رسم المتجر، فيطابق ما تحصّله ما دفعه الزبون. WeCan تعريفتها مدمجة في `DELIVERY_COMPANIES.wecan.tariff` (من ملف أسعارهم، يتجاوزها حقل `priceFix`) وتُطبَّق عند كل تحميل للإعدادات وفي `shipCoData`. `refreshStalePrices` تجدّد أسعار الشركات المفعّلة كل 3 أيام بصمت (إلا ذات التعريفة المدمجة). Noest/ZR/Maystro/Ecotrack ترسل المجموع كاملاً (`montant`/`amount`) فلا تحتاج ذلك.
- (v1.89.919) **WeCan تبني الطلب من «مجموع فرعي (price) + رسم توصيل من تعريفتها»**: نرسل `price` = مجموع الزبون − رسمها (`carrierFee`) مع `delivery_fee` و`shipping_type` و`freeshipping:false` (إرسال المجموع كاملاً يجعل المجموع الفرعي 0 والتوصيل = المبلغ كله: خطأ 1.89.897). `/parcels` لا تحفظ `is_fragile`/`allow_open` ⟵ نكتب `[FRAGILE]`/`[NE PAS OUVRIR]` في `product_list`.

- **WeCan (1.89.958، ثبت بتجارب حقيقية):** الصيغة الافتراضية `legacy=2` (الحقل فارغ): `POST /parcels` بـ`price`=المجموع كاملاً **بلا `delivery_fee` ولا `shipping_type`** ⇒ يدخل الطلب Expéditions «En préparation» (وتظهر نسخة في «Commandes de l'entrepôt» بـ«En Attente»)، Montant صحيح، يعرض «Sous-total 0 / Frais = كل المبلغ» (تجميلي). الصيغة الحديثة (`delivery_fee`+`shipping_type`، `legacy=0`) تُدخله «Commandes/En traitement». **لا يمكن** تحديد خيار التوصيل (منزل/مكتب) ولا Fragile/Autoriser l'ouverture: `PATCH /orders/{id}` ⇒ 403 «Cannot update confirmed orders»؛ `PATCH /parcels/{tracking}` (`legacy=7`) يقبل الحقول ولا يطبّقها؛ `shipping_type` وحده (`legacy=3`) يفشل؛ `shipping_option` (`legacy=5`) يحتاج `tariff_uuid` لكل ولاية من مسار لوحتهم الداخلي. لا لواحق على `product_list`. التعريفة المدمجة 58 ولاية تطابق شبكة WeCan الرسمية (PDF 2026‑11‑09). الوثائق: `https://wecanservices.com/docs/api.json`.

## تكاليف الشحن لنموذج الطلب المضمَّن (v1.89.974)
إعداد `fsc` في عنصر «نموذج الطلب (الأصلي)» ← `oc.sc` في رابط الإطار: `""`(لا يُرسَل) = حسب `shipCo` للمنتج، `def` = الشركة الافتراضية، `zones` = أسعار مناطق التوصيل. يطبّقه `app.js` عبر `__OCSC`/`pshipCo(p)` في كل استدعاءات `shipQuote` الخاصة بالمنتج (السلة لا تتأثر). تغييره يحتاج إعادة نشر الصفحة.

## فصل المدفوعات والإحصائيات حسب الشركة
- `assets/js/admin-costats.js` (`AdminCoStats`): الشركة = شركة وسم `🚚` على الطلب (لا شركة المنتج الافتراضية)؛ الطلبات بلا وسم = «غير مرسلة». يغذّي بطاقة التحليلات و`admin-payments.js` (شرائح الشركات `S.co` + جدول الخلاصة العامة). تسوية ياليدين (`sItems`/`sumSettle`/`settleCells`) لطرود `co==="yalidine"` فقط؛ `inCo` يقبل أي شركة أخرى بمجرد رقم التتبع. الاختبار `scripts/test-costats.js`.

- **(v1.89.1221) لا جداول أسعار متجر في الكود المشترك:** أُزيلت تعريفتا WeCan وDHD المدمجتان؛ كل متجر يحتفظ بجدوله في إعداداته (`priceBase` يُرحَّل تلقائياً من أسعاره الحالية، و`priceFix` تعديلاته اليدوية) والـAPI هو المصدر عند `priceSrc=api`. ترتيب الأولوية: `priceFix` ثم (`api` ثم `priceBase` للناقص) أو (`priceBase` ثم `api`). أي شركة جديدة بجدول أسعار تدخل عبر إعدادات المتجر لا عبر الكود.

- **(v1.89.1222) صحة التوصيل:** `assets/js/admin-delhealth.js` (`AdminDelHealth`): صفوف الصحة وفحص أسبوعي واعتماد أسعار الحساب. أي شركة جديدة لها `feesRequest` تدخل تلقائياً؛ `fetchCompanyPrices` يحفظ `apiPrices`/`drift`/`checkedAt`. اختبر بـ`test-delivery-health.js`. شركة `feesGeneric:true` (WeCan: `/fees` تعريفة عامة من الجزائر تتجاهل الانطلاق ولا تطابق العقد) لا تُفحص ولا تُنبَّه على «فرق»؛ `PROBE` فارغ (لا مسار خيارات معروف). الطلب اليدوي يعرض دائماً تنبيه «أسعار التوصيل تقديرية» (`genNote` في `admin-manualorder.js`، `#mo-gen`) لأي شركة `feesGeneric`. عند وجود `optionsFix`/`options` للشركة الافتراضية يختار الطلب اليدوي أرخص ناقل افتراضياً (`cheapDef`) ويقدّم خيار «توصيل مجاني» (`#mo-free`: الرسم 0 ومقفل، `extra["توصيل مجاني"]`، والناقل يبقى مسجَّلاً).
- **(v1.89.1233) عنوان المكتب:** يُحفظ وقت الطلب في `extra["📍 عنوان المكتب"]` (المتجر `deskAddrOf` في app.js، واليدوي `ad.deskAddrOf`)؛ `Admin.deskAddrRow` يعرضه مع نسخ في المعاينتين، و`ensureDeskAddr` يثبّته للقديم عبر `updateOrderFields({extra})`. اختبر بـ`test-desk-addr.js`.
- **(v1.89.1237) واتساب برسالة جاهزة:** `Admin.orderWaText(o)`/`orderWaUrl(o)` يبنيان رسالة (اسم الزبون، المنتجات، التوصيل وعنوان المكتب، الرسم، الإجمالي) لزر واتساب في معاينة الطلب وأيقونة 💬 (`whatsappLinkHtml(phone, o)`). اختبر بـ`test-wa-order.js`.
- **(v1.89.1238) فايبر وتلغرام:** `Admin.chatBtnsHtml(o, cls)` (فايبر `viber://chat?number=%2B…&draft=` وتلغرام `t.me/+…` مع `chatCopy` لنسخ الرسالة) في معاينة الطلب و`callBtnsHtml` وجهة `contact(ph, o)` في admin-yalidine.js؛ الأصناف `.yd-cb.vb/.tg` في admin-glass.css.
- **(v1.89.1240) طرد بلا حالة:** `Admin.noStatusMark(id, empty)` يسجّل (localStorage `alyssum_ship_ns`) أول مزامنة وجدت الحالة فارغة، و`coStale(o)` ⟵ true بعد 30 دقيقة (خام فارغ أو «تم الإرسال للشركة») فتظهر «لا حالة من الشركة بعد» في الرئيسية (`realSt`) والمسجلة والمعاينة. اختبر بـ`test-co-stale.js`.
- **(v1.89.1243) عدة حملات لنفس المنتج:** مفاتيح `fin.ads`: `slug` ثم `slug#2`/`#3`…؛ `adBase(k)` يستخرج المنتج، `adNewKey` يولّد المفتاح، و`adAllCamps()` تُرجع `{id,slug,key,…}`. `adPick(sl, t, o)` يفضّل الحملة التي يطابق `cfg.name` وسمَ الطلب `extra["📣 الحملة"]` ضمن نافذتها، وإلا أول نافذة ثم حملة بلا نافذة؛ وكل نداءات `adPick/adFor/adFixed` داخل `computeFinance` تمرّر الطلب. حذف الأولى يرقّي التالية. بطاقة الرئيسية تستعمل `c.key`. اختبر بـ`test-multi-campaign.js`.
- **(v1.89.1247) إعادة التوجيه التلقائي:** `Admin.fallbackOn()` صار false ما لم يُفعَّل `AdminDispatch._S.cfg.fallback === true` (لم تكن صامتة تنقل طلب WeCan إلى ياليدين)، وعند تفعيله يعرض `_sendWithFallback` `showNotice` دائماً بالشركتين والتتبع. اختبر بـ`test-fallback-default.js` (وفحوص `test-hand` تضبط `fallback:true` صراحةً).
- **(v1.89.1248) أرشيف المرسَلة:** `assets/js/admin-sentarchive.js` (`AdminSent.open(day)`، مسجَّل في `shared-files.json`) يعرض طلبات يوم من `AdminYd.sentLog()` (= `alyssum_yd_sent` يملؤه `noteSent` عند كل `saveTracking`، سقف 400) مع الشركة وتنبيه «غير الافتراضية» وCSV؛ زرّه `#ship-sent-btn` في الطلبات المسجلة و`data-go="sent"` في اختصارات الرئيسية. اختبر بـ`test-sent-archive.js`.
- **(v1.89.1249) قائمة ما قبل الإرسال:** `assets/js/admin-presend.js` (`AdminPreSend.open()`، مسجَّل في `shared-files.json`): المؤكَّد غير المرسَل مع `orderCompanyKey` والتحذيرات (`priceCheck`/`addrFix`/مكتب) و`bordItems`، وإرسال المحدَّد عبر `bulkSend`. الإرسال التلقائي عند التأكيد `autoOpt("send")` مفعّل افتراضياً في `afterManualStatus` فلا يبقى طلب مؤكَّد؛ مفتاحه في النافذة ومزامَن بـ`PrivSync` (`alyssum_auto_send`). زرّاه `#presend-btn` واختصار الرئيسية `data-go="presend"`. اختبر بـ`test-presend.js`.
- (v1.89.1282) **E-com Delivery (`ecomdelivery`)** = واجهة ecom-dz.com API v2: ترويسات `X-API-Key`/`X-API-Token`؛ الإنشاء `POST /colis` بمصفوفة ويردّ 201 حتى لو فشل السطر (النجاح من `resultats[0].ok`)؛ Stop Desk يُحلّ رمزه من `/stopdesks` في `prepare`؛ الطرد يُنشأ `confirmee:0` (En préparation). اختبار `scripts/test-ecom-delivery.js`. غير مُجرَّب على حساب حقيقي؛ ينقص `/colis/statuts` و`/colis/confirmer` و`ref_article` للحسابات بمخزون.

## تنبيهات التسليم (v1.89.1345)
- `assets/js/admin-delivery-alerts.js` (`AdminDlvAlerts`): يلفّ `Admin.setShipRaw` ويصنّف نص الحالة بـ`stageOf` (desk = وصل المكتب وينتظر الزبون، noans = لم يردّ على الموزّع) ويحفظ الحالة في `Priv("dlv_alerts")`؛ بطاقة أعلى `#ship-banner` في «الطلبات المسجلة». حالة شركة جديدة لا تُطلق تنبيهاً ← أضف كلماتها إلى `DESK`/`NOANS` (بعد `fold`: بلا تشكيل لاتيني، `_` و`-` مسافات). الاختبار `scripts/test-dlv-alerts.js`.

## رسالة الطلب على واتساب (v1.89.1558)
تُبنى في `app.js` (`waTxt`/`waQtyText`) من إعدادات `checkout.json`: `waGreet` `waIntro` `waPay` `waShowOld` (فارغ = الافتراضي؛ `{الموقع}` = اسم المتجر)، وتحريرها من بطاقة «رسالة الطلب على واتساب» في «نموذج الطلب» (`co-wa-*` + `waMsgPreview`). اختبار: `scripts/test-wa-msg.js`. الإرسال يدوي من الزبون (wa.me) لا آلي.

## نصوص نموذج الطلب العامة = إعدادات عنصر المطوّر (v1.89.1561)
`checkout.json` ← `oc: {t, L:{…}, x:[…]}` بالشكل نفسه الذي يرسله عنصر «نموذج الطلب» في `oc` (مفاتيح `L` من `ofParam` في pagebuilder.js)، تُدخَل من بطاقة «نصوص النموذج وعناصره» (`CO_OC_TEXTS`/`CO_OC_TOGGLES` في admin.html) وتُحفظ المخالِفة للافتراضي فقط. المحرّك في `app.js`: `applyOcTexts(oc, W, noBtn)` + `__ocHideCss` + `__ocMerge` (إعداد الصفحة فوق العام). رسالة واتساب للصفحة: `oc.wg/wi/wp` وx:`wo`. اختبار: `scripts/test-checkout-oc.js`. لإضافة نص جديد: ضعه في مصفوفة `CO_OC_TEXTS` وفي `ofParam` وفي `applyOcTexts`.

## أقسام «نموذج الطلب» في اللوحة
ثلاثة أقسام عبر `Admin.coTab` (المحتوى / المظهر / إعدادات متقدمة، `#co-pane-*`)؛ بطاقة جديدة تُوضَع في القسم المناسب: المحتوى (نصوص/أزرار/حقول/رسالة واتساب)، المظهر (الألوان)، المتقدمة (الحماية أولاً، رقم واتساب، سلوك الطلب). اختبار: `scripts/test-checkout-oc.js`.

## العام هو الأصل للنموذج (v1.89.1565)
عنصر `orderorig` في المطوّر يقرأ `Admin.checkout` عبر `PB.ocGet/ocHidden/OC_TOG` (pagebuilder.js) فيعرض قيم العام افتراضياً ويخفي ما أخفاه، وقرار الصفحة بإظهاره = `set.fy` → `oc.y`؛ التضمين في app.js يدمج العام تحت الصفحة وقت التشغيل (`__ocMerge`/`__ocHideEmbed`). مفاتيح جديدة في العام تُضاف في `CO_OC_TEXTS` (admin.html) وفي `ofFill`.

## بنية إعدادات إضافة نموذج الطلب
مرآة عنصر `orderorig`: تبويبات محتوى/تنسيق/متقدم (`Admin.coTab`)، ومجموعتا «المحتوى»/«خيارات العرض» قابلتا للطيّ (`Admin.coAcc`)، وتنسيق عام `oc.bg/tc/bd/ac/bt/fb/tb/cb/wb/r/z/ol` (`CO_STYLE`، `__ocStyleCss` في app.js). إعداد جديد في العنصر ⟵ أضفه في العام بالمفتاح نفسه.

## تأكيد الطلب اليدوي تلقائياً
الطلب اليدوي الجديد يُؤكَّد دائماً بالكود في admin-manualorder.js (`autoC = mode !== "edit"`، تستدعي `confirmOrder`) بلا خانة ولا إعداد (حُذفت `mo-autoc` و`manConfOn/setManConf` في v1.89.1666)؛ الإرسال للشركة يتبع `autoOpt("send")`. اختبار: `scripts/test-manual-autoconfirm.js`.

## رسالة جماعية حسب المنتج (العملاء)
**العملاء الموحَّد (v1.89.1657؛ كان إعادة الشراء + العملاء + الزبائن الأوفياء):** صفحة واحدة في `admin-customers.js`: كل الزبائن حسب الهاتف + فلتر المنتج (`canonizer`: يوحّد تسميات المنتج بالـslug المحفوظ مع البند ثم بمطابقة الاسم المطبَّع ثم بدمج يدوي `notes.aliases` في `customers.json`) + شرائح جديدة `due` (جاهز لإعادة الشراء من `Admin.repeatCandidates`) و`loyal` (مسلَّمة ≥ `loyalty.threshold`). الإرسال: `act(kind,c)` ← `resale` (`Admin.sendRepeat(ph,cand)` بكود شخصي) أو `loyal`/`gift` (واتساب بنص `loyalty.message`/`loyalty.giftMessage`)، وطابور جماعي (نقرة لكل زبون)، والحالة من `alyssum_repeat_sent` و`alyssum_loyalty_flags`. «الرسائل والهدايا» داخل الصفحة تكتب `repeat.json` عبر `Admin.saveRepeat(silent,R)` و`loyalty.json` عبر `Admin.saveLoyalty(L)`. التبويبان القديمان `repeat`/`loyalty` يحوّلان إلى العملاء (الشريحة due/loyal) ولا زر لهما. اختبار: `scripts/test-customers-unified.js`.

**صفحة «إدارة العملاء والتسويق» (v1.89.1660، تصميم نموذج صاحب المتجر):** `admin-customers.js` بأربعة تبويبات داخلية (`tab`: customers/bulk/campaigns/loyalty؛ التبويبان القديمان repeat/loyalty يحوّلان إلى customers بشريحة due/loyal): مؤشرات، إجراءات سريعة، شريط بطاقات المنتجات (`data-prod`) وبعد اختيار منتج يظهر `pstat` (مرات الشراء وإنفاق العميل من المنتج، مسلَّمة فقط)، قائمة بقائمة ⋮ (`data-rm`: detail/wa/resale/loyal/gift/opt). **الرسائل الجماعية (v1.89.1663، تصميم نموذج ثانٍ):** `bk.mode` (product/segment/due/loyal/manual) يشتق `bk.aud` عبر `syncAud()`؛ مؤشرات، قوالب `BK_TPLS` وإدراج `BK_VARS`، معاينة بشكل واتساب، شريط سفلي `#bk-bar` (يُحدَّث بـ`bulkRefresh`). بلا «جدولة لاحقاً» ولا «معدل الاستجابة» (لا بيانات) ولا تبويب حملات. `bulkAudience()` تُرجع المستلمين بلا تكرار (بالهاتف) وتستبعد غير الصالح `/^0[567]\d{8}$/` والقائمة السوداء ومن `optout` في `notes`؛ المعاينة ثم خانة تأكيد تفعّل «بدء الإرسال»، والإرسال طابور بنقرة لكل عميل (لا إرسال آلي) ودعوة التسجيل نصها قابل للتعديل (`repeat.inviteMsg`، رموز `{link}`/`{gift}`؛ الافتراضي `Admin.registerLineDefault()`). الولاء: `loyalty.threshold` أو `loyalty.minSpend` (إنفاق مسلَّم). اختبار: `scripts/test-customers-unified.js` و`test-customers-oneline.js`.

## رسالة واتساب = قالب كامل (v1.89.1571)
`WA_TPL`/`waTpl`/`waFill` في app.js يطابقان `Admin.WA_TPL_DEF` حرفياً (يتحقق test-wa-msg.js)؛ متغيّر جديد ⟵ أضفه في `vars` بالبناء (صفحة المنتج والسلة) وفي `WA_VARS` و`waMsgPreview` في admin.html.

## إعدادات إضافة النموذج تُولَّد من تعريف عنصر المحرر (v1.89.1572)
`Admin.ofdSpec()` تقرأ `PB.WIDGETS.orderorig.ctl` (مع `OF_SKIP` لما يخصّ صفحة بعينها) وتُولّد الحقول؛ القيم المخالِفة للافتراضي في `ofd` (مفاتيح العنصر)، و`oc` مشتقّ بـ`PB.ofParam`. **تحكّم جديد في العنصر يظهر في الإضافة تلقائياً**؛ لا تكتب حقولاً يدوية. اختبار: `test-checkout-oc.js`.


- v1.89.1668: نافذة المنتج بتبويبات (`Admin.prodTab`: basic/price/ship/pages/seo/types)، العروض في قائمة واحدة وتحتها `f-ocost` داخل `<details>` تتبع الصفوف (`ocRefresh`)؛ أي حقل جديد يوضع في التبويب المناسب بمعرّف `f-*`، واختبارها `scripts/test-product-modal.js`.

- v1.89.1671: تعطيل العروض: `offersOff` ([{…offer, at}]) بجانب `offers`؛ لا تقرأ الواجهة الأمامية إلا `offers`.

- v1.89.1672: تعديل الطلب (`admin-manualorder.js`): `priceBar` يقارن سعر كل سطر بسعر منتجه/عرض كميته الحالي ويقدّم زر تحديث (لا تحديث صامت)؛ اختباره `test-manual-priceupdate.js`.
