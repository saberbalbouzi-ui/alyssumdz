| `admin_analytics()` | authenticated | `is_admin()` داخل الجسم | سليم (T2) |
| `admin_presence()` | authenticated | `is_admin()` داخل الجسم | سليم (T2) |
| `audit_event(text,text,jsonb)` | authenticated | مالك أو موظف نشط فقط؛ `audit_event` حصراً لـlogin/logout/mfa.* | سليم (T2/S5: A⇒unauthorized؛ agent⇒يُسجَّل) |
| `audit_perf(integer)` | authenticated | مالك أو موظف نشط فقط؛ `audit_event` حصراً لـlogin/logout/mfa.* | سليم (T2/S5: A⇒unauthorized؛ agent⇒يُسجَّل) |
| `audit_stats(integer)` | authenticated | مالك أو موظف نشط فقط؛ `audit_event` حصراً لـlogin/logout/mfa.* | سليم (T2/S5: A⇒unauthorized؛ agent⇒يُسجَّل) |
| `customer_claim_gift(jsonb)` | anon + authenticated | رمز جلسة 48 حرفاً مخزَّن بصمته 180 يوماً (`_cust_from_token`) | سليم (S6: رمز خاطئ ⇒ unauthorized؛ حامل الرمز = صاحبه) |
| `customer_link_order(jsonb)` | anon + authenticated | رمز جلسة 48 حرفاً مخزَّن بصمته 180 يوماً (`_cust_from_token`) | سليم (S6: رمز خاطئ ⇒ unauthorized؛ حامل الرمز = صاحبه) |
| `customer_login(jsonb)` | anon + authenticated | قفل 5 محاولات/10د **لكل هاتف** (تُرجع قيمة فيُحفظ العدّاد) | مقبول؛ يتيح قفل ضحية (F6) |
| `customer_logout(jsonb)` | anon + authenticated | رمز جلسة 48 حرفاً مخزَّن بصمته 180 يوماً (`_cust_from_token`) | سليم (S6: رمز خاطئ ⇒ unauthorized؛ حامل الرمز = صاحبه) |
| `customer_me(jsonb)` | anon + authenticated | رمز جلسة 48 حرفاً مخزَّن بصمته 180 يوماً (`_cust_from_token`) | سليم (S6: رمز خاطئ ⇒ unauthorized؛ حامل الرمز = صاحبه) |
| `customer_my_gifts(jsonb)` | anon + authenticated | رمز جلسة 48 حرفاً مخزَّن بصمته 180 يوماً (`_cust_from_token`) | سليم (S6: رمز خاطئ ⇒ unauthorized؛ حامل الرمز = صاحبه) |
| `customer_register(jsonb)` | anon + authenticated | حدّ 60/ساعة عالمي + `_rl_hit` 8/ساعة لكل IP + هاتف جزائري | مقبول |
| `customer_update(jsonb)` | anon + authenticated | رمز جلسة 48 حرفاً مخزَّن بصمته 180 يوماً (`_cust_from_token`) | سليم (S6: رمز خاطئ ⇒ unauthorized؛ حامل الرمز = صاحبه) |
| `editor.can_upload(text)` | anon + authenticated | يفحص منحة موقّتة 10د في editor.upload_grants | سليم |
| `editor_asset_grant(jsonb)` | anon + authenticated | مفتاح محرّر واحد (sha256) + تبطئة 0.3ث/فشل (لا تصاعد فعلي) | **F5**: لا قفل ولا تصعيد (editor.fails=0)؛ قوة المفتاح هي الحماية الوحيدة |
| `editor_design_load(jsonb)` | anon + authenticated | مفتاح محرّر واحد (sha256) + تبطئة 0.3ث/فشل (لا تصاعد فعلي) | **F5**: لا قفل ولا تصعيد (editor.fails=0)؛ قوة المفتاح هي الحماية الوحيدة |
| `editor_design_save(jsonb)` | anon + authenticated | مفتاح محرّر واحد (sha256) + تبطئة 0.3ث/فشل (لا تصاعد فعلي) | **F5**: لا قفل ولا تصعيد (editor.fails=0)؛ قوة المفتاح هي الحماية الوحيدة |
| `editor_ping(jsonb)` | anon + authenticated | مفتاح محرّر واحد (sha256) + تبطئة 0.3ث/فشل (لا تصاعد فعلي) | **F5**: لا قفل ولا تصعيد (editor.fails=0)؛ قوة المفتاح هي الحماية الوحيدة |
| `editor_project_create(jsonb)` | anon + authenticated | مفتاح محرّر واحد (sha256) + تبطئة 0.3ث/فشل (لا تصاعد فعلي) | **F5**: لا قفل ولا تصعيد (editor.fails=0)؛ قوة المفتاح هي الحماية الوحيدة |
| `editor_project_delete(jsonb)` | anon + authenticated | مفتاح محرّر واحد (sha256) + تبطئة 0.3ث/فشل (لا تصاعد فعلي) | **F5**: لا قفل ولا تصعيد (editor.fails=0)؛ قوة المفتاح هي الحماية الوحيدة |
| `editor_project_rename(jsonb)` | anon + authenticated | مفتاح محرّر واحد (sha256) + تبطئة 0.3ث/فشل (لا تصاعد فعلي) | **F5**: لا قفل ولا تصعيد (editor.fails=0)؛ قوة المفتاح هي الحماية الوحيدة |
| `editor_projects(jsonb)` | anon + authenticated | مفتاح محرّر واحد (sha256) + تبطئة 0.3ث/فشل (لا تصاعد فعلي) | **F5**: لا قفل ولا تصعيد (editor.fails=0)؛ قوة المفتاح هي الحماية الوحيدة |
| `editor_versions(jsonb)` | anon + authenticated | مفتاح محرّر واحد (sha256) + تبطئة 0.3ث/فشل (لا تصاعد فعلي) | **F5**: لا قفل ولا تصعيد (editor.fails=0)؛ قوة المفتاح هي الحماية الوحيدة |
| `expert_contact(jsonb)` | anon + authenticated | بوابة «موقع مسجَّل» عبر `_ex_site(origin)` | **ثغرة F4**: تُتجاوز بـsaas_submit؛ تُرجع واتساب الخبير (S2) |
| `expert_delete(jsonb)` | anon + authenticated | معرّف+مفتاح 244 بت (key_hash)، تبطئة ثابتة 0.4ث عند الخطأ | سليم (S3) |
| `expert_get(jsonb)` | anon + authenticated | عامة؛ بلا واتساب ولا مفتاح | سليم |
| `expert_me(jsonb)` | anon + authenticated | معرّف+مفتاح 244 بت (key_hash)، تبطئة ثابتة 0.4ث عند الخطأ | سليم (S3) |
| `expert_pause(jsonb)` | anon + authenticated | معرّف+مفتاح 244 بت (key_hash)، تبطئة ثابتة 0.4ث عند الخطأ | سليم (S3) |
| `expert_register(jsonb)` | anon + authenticated | عامة؛ حدّ عالمي 30/ساعة | **F6** يُستنزف بـ30 طلباً (S3) |
| `expert_report(jsonb)` | anon + authenticated | بوابة موقع مسجَّل + شروط (اتصال سابق ≥48 ساعة) | **F4** نفس تجاوز بوابة الموقع |
| `expert_review(jsonb)` | anon + authenticated | بوابة موقع مسجَّل + شروط (اتصال سابق ≥48 ساعة) | **F4** نفس تجاوز بوابة الموقع |
| `expert_update(jsonb)` | anon + authenticated | معرّف+مفتاح 244 بت (key_hash)، تبطئة ثابتة 0.4ث عند الخطأ | سليم (S3) |
| `experts_admin_reset_key(jsonb)` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `experts_admin_review(jsonb)` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `experts_admin_status(jsonb)` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `experts_admin_verify(jsonb)` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `experts_categories()` | anon + authenticated | عامة؛ بلا واتساب ولا مفتاح | سليم |
| `experts_search(jsonb)` | anon + authenticated | عامة؛ بلا واتساب ولا مفتاح | سليم |
| `form_token()` | anon + authenticated | عامة بمدخلات محدودة الطول | سليم |
| `has_perm(text)` | authenticated | تعيد منطقاً فقط؛ تفحص بريد JWT مقابل admins/staff/saas_admins | سليم (T2) — لا تسريب بيانات |
| `hub_my_sites()` | authenticated | تُرشِّح بـ`lower(m.email)=lower(jwt.email)` لا بـuid؛ لا تُرجع الأسرار | مقبول الآن؛ **F8/G4** الإسناد بالبريد (T-S5: sub=A + بريد B ⇒ موقع B) |
| `is_admin()` | authenticated | تعيد منطقاً فقط؛ تفحص بريد JWT مقابل admins/staff/saas_admins | سليم (T2) — لا تسريب بيانات |
| `is_saas_admin()` | authenticated | تعيد منطقاً فقط؛ تفحص بريد JWT مقابل admins/staff/saas_admins | سليم (T2) — لا تسريب بيانات |
| `log_question(text,text,text)` | anon + authenticated | عامة بمدخلات محدودة الطول | سليم |
| `owner_inbox_import(text,jsonb)` | authenticated | `is_admin()` داخل الجسم | سليم (T2) |
| `owner_inbox_ingest(text,jsonb)` | anon + authenticated | رمز x-ingest-token (بصمة مخزّنة) في الترويسة | سليم بالقراءة؛ لم يُختبر (يحتاج ترويسة حقيقية) |
| `owner_inbox_token_create(text)` | authenticated | `is_admin()` داخل الجسم | سليم (T2) |
| `owner_inbox_token_revoke(uuid)` | authenticated | `is_admin()` داخل الجسم | سليم (T2) |
| `pack_mark(text,boolean)` | authenticated | `has_perm('pack')` | سليم (T2: packer/admin فقط) |
| `pack_orders()` | authenticated | `has_perm('pack')` | سليم (T2: packer/admin فقط) |
| `public_viewers(text)` | anon + authenticated | عامة بمدخلات محدودة الطول | سليم |
| `ruqya_book(jsonb)` | anon + authenticated | عامة؛ تسعير خادمي؛ سقف الفترة 5؛ تحقق واتساب | مقبول (ruqya خاص بأليسوم؛ **F9** خطر إنزالها بإعادة v01b) |
| `ruqya_config()` | anon + authenticated | عامة؛ تسعير خادمي؛ سقف الفترة 5؛ تحقق واتساب | مقبول (ruqya خاص بأليسوم؛ **F9** خطر إنزالها بإعادة v01b) |
| `ruqya_lookup(text)` | anon + authenticated | حدّ IP 15/10د؛ 8 أرقام فأكثر؛ يعيد آخر 3 أرقام | **F11** مُحدِّد وجود لاسم/هاتف مريض (S6) |
| `ruqya_mark_noshow(bigint)` | authenticated | `is_admin()` داخل الجسم | سليم (T2) |
| `ruqya_portal_claim(text)` | authenticated | معطّلتان: ترميان استثناء دائماً (use_invite2 / pin_required) | سليم (T2) لكن الأفضل سحب EXECUTE |
| `ruqya_portal_claim2(text,text)` | authenticated | رمز 256 بت + PIN من 6 أرقام (5 محاولات ثم يُبطَل الرابط) + auth.uid() | سليم (S1/S1b)؛ **F5**: حدّ IP لا يعدّ المحاولات الفاشلة؛ الرمز حامله لا شخصاً |
| `ruqya_portal_invite(bigint)` | authenticated | معطّلتان: ترميان استثناء دائماً (use_invite2 / pin_required) | سليم (T2) لكن الأفضل سحب EXECUTE |
| `ruqya_portal_invite2(bigint)` | authenticated | `is_admin()` داخل الجسم | سليم (T2) |
| `ruqya_portal_me()` | authenticated | `auth.uid()` ← ملف واحد، زيارات `shared` فقط | سليم (S1: A لا يرى ملاحظة B ولا غير المشارَكة) |
| `ruqya_portal_unlink(bigint)` | authenticated | `is_admin()` داخل الجسم | سليم (T2) |
| `ruqya_taken(date)` | anon + authenticated | عامة؛ تسعير خادمي؛ سقف الفترة 5؛ تحقق واتساب | مقبول (ruqya خاص بأليسوم؛ **F9** خطر إنزالها بإعادة v01b) |
| `ruqya_wa_verify(bigint)` | authenticated | `is_admin()` داخل الجسم | سليم (T2) |
| `saas_ai_summary()` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_ai_topup(uuid,integer,integer)` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_ai_topup_video(uuid,integer)` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_calib_issues(integer)` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_carrier_fixes()` | anon + authenticated | عامة حسب origin/host؛ ترجع حالة الموقع ومقتطفات غير حساسة | مقبول (تعداد المواقع ممكن بالنطاق) |
| `saas_deadlines()` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_fix_del(bigint)` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_fix_set(text,text,text,text,text)` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_fixes_admin()` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_lifecycle_run()` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_reply(uuid,text,boolean,text)` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_rotate_token(uuid)` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_site_by_host(text,text)` | anon + authenticated | عامة حسب origin/host؛ ترجع حالة الموقع ومقتطفات غير حساسة | مقبول (تعداد المواقع ممكن بالنطاق) |
| `saas_site_ping(jsonb)` | anon + authenticated | عامة حسب origin/host؛ ترجع حالة الموقع ومقتطفات غير حساسة | مقبول (تعداد المواقع ممكن بالنطاق) |
| `saas_site_status(jsonb)` | anon + authenticated | عامة حسب origin/host؛ ترجع حالة الموقع ومقتطفات غير حساسة | مقبول (تعداد المواقع ممكن بالنطاق) |
| `saas_stats(integer)` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_stats2()` | authenticated | `is_saas_admin()` داخل الجسم (بلا aal) | سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق |
| `saas_submit(jsonb)` | anon + authenticated | لا مصادقة. حدّ 12/ساعة للأصل و120/ساعة عالمياً. `origin` من العميل | **ثغرة F3**: يستبدل بريد/هاتف عميل موجود، ينشئ مواقع active، يربط تذاكر بموقع غيره، ويُستنزف الحدّ |
| `saas_ticket_reply(jsonb)` | anon + authenticated | معرّف التذكرة UUID هو السرّ الوحيد | مقبول (122 بت)؛ **F10** أي تسرّب للمعرّف = قراءة/كتابة (S2b) |
| `saas_ticket_view(jsonb)` | anon + authenticated | معرّف التذكرة UUID هو السرّ الوحيد | مقبول (122 بت)؛ **F10** أي تسرّب للمعرّف = قراءة/كتابة (S2b) |
| `staff_me()` | authenticated | تعيد دورك أنت فقط (role=null لغير الموظف) | سليم (T2: A→role null) |
| `submit_order(jsonb)` | anon + authenticated | عامة؛ حارس نموذج موقَّع/ IP/ قائمة حظر/ رمز زبون اختياري | مقبول (V-01) |
| `track_hit(text,text,boolean)` | anon + authenticated | عامة بمدخلات محدودة الطول | سليم |
| `track_order(jsonb)` | anon + authenticated | رقم التتبع فقط؛ حالة/ولاية/بلدية بلا اسم ولا هاتف | سليم (S6) |
| `track_ping(text,text)` | anon + authenticated | عامة بمدخلات محدودة الطول | سليم |
| `validate_promo(jsonb)` | anon + authenticated | كود+هاتف مرتبطان؛ عدّاد فشل **عام** 60/10د | **F6** يُستنزف بـ60 كوداً خاطئاً فيُحجب الزبائن (S6b) |
