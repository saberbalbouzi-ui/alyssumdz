# يولّد جداول الجرد (Markdown) من مخرجات inventory-prod.txt (كتالوج PostgreSQL المحلي) + قواعد توصيف موثَّقة بالكود
import re, sys, os
SC = os.path.dirname(os.path.abspath(__file__))
lines = open(f"{SC}/inventory-prod.txt", encoding="utf-8").read().splitlines()
tabs, funcs, mode = [], [], None
for l in lines:
    if l.startswith("=== TABLES"): mode = "t"; continue
    if l.startswith("=== FUNCTIONS"): mode = "f"; continue
    if mode == "t" and "|" in l: tabs.append(l.split("|", 5))
    elif mode == "f" and "|" in l: funcs.append(l.split("|"))

# ---- الجداول ----
def tverdict(name, rls, a, u, pol):
    if name.startswith("storage.objects"):
        return ("RLS: سياسة إدخال واحدة editor_upload (bucket=editor + منحة 10 دقائق من editor.can_upload). لا سياسة قراءة/تعديل/حذف ⇒ ممنوعة", "سليم — مُختبَر: anon وA يُرفضان في tenants/editor بلا منحة (S7)")
    if "is_saas_admin()" in pol:
        return ("RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**)", "سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة")
    if "has_perm" in pol and "is_admin()" in pol:
        return ("RLS: `is_admin()` (aal2 إن وُجد MFA) + `has_perm()` للموظفين بحسب الصلاحية", "سليم — مُختبَر T1/T1b: A/B/anon = 0 صفوف؛ agent يقرأ orders فقط؛ مالك MFA@aal1 = 0")
    if "is_admin()" in pol:
        return ("RLS: `is_admin()` (جدول admins + aal2 عند MFA)", "سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد")
    return ("(لا سياسات)", "؟")
trows = []
for t in tabs:
    name, rls, force, anon, auth, pol = [x.strip() for x in t]
    if anon == "----" and auth == "----": continue
    prot, ver = tverdict(name, rls, anon, auth, pol)
    who = ("anon " + anon + " · " if anon != "----" else "") + "authenticated " + auth
    trows.append(f"| `{name}` | {who} | {prot} | {ver} |")
closed = [t[0].strip() for t in tabs if t[3].strip() == "----" and t[4].strip() == "----"]

# ---- الدوال ----
ov = {}
def S(names, prot, ver):
    for n in names.split(): ov[n] = (prot, ver)
S("is_admin has_perm is_saas_admin", "تعيد منطقاً فقط؛ تفحص بريد JWT مقابل admins/staff/saas_admins", "سليم (T2) — لا تسريب بيانات")
S("staff_me", "تعيد دورك أنت فقط (role=null لغير الموظف)", "سليم (T2: A→role null)")
S("hub_my_sites", "تُرشِّح بـ`lower(m.email)=lower(jwt.email)` لا بـuid؛ لا تُرجع الأسرار", "مقبول الآن؛ **F8/G4** الإسناد بالبريد (T-S5: sub=A + بريد B ⇒ موقع B)")
S("admin_analytics admin_presence", "`is_admin()` داخل الجسم", "سليم (T2)")
S("audit_event audit_stats audit_perf", "مالك أو موظف نشط فقط؛ `audit_event` حصراً لـlogin/logout/mfa.*", "سليم (T2/S5: A⇒unauthorized؛ agent⇒يُسجَّل)")
S("owner_inbox_import owner_inbox_token_create owner_inbox_token_revoke", "`is_admin()` داخل الجسم", "سليم (T2)")
S("owner_inbox_ingest", "رمز x-ingest-token (بصمة مخزّنة) في الترويسة", "سليم بالقراءة؛ لم يُختبر (يحتاج ترويسة حقيقية)")
S("pack_orders pack_mark", "`has_perm('pack')`", "سليم (T2: packer/admin فقط)")
S("ruqya_mark_noshow ruqya_wa_verify ruqya_portal_invite2 ruqya_portal_unlink", "`is_admin()` داخل الجسم", "سليم (T2)")
S("ruqya_portal_invite ruqya_portal_claim", "معطّلتان: ترميان استثناء دائماً (use_invite2 / pin_required)", "سليم (T2) لكن الأفضل سحب EXECUTE")
S("ruqya_portal_claim2", "رمز 256 بت + PIN من 6 أرقام (5 محاولات ثم يُبطَل الرابط) + auth.uid()", "سليم (S1/S1b)؛ **F5**: حدّ IP لا يعدّ المحاولات الفاشلة؛ الرمز حامله لا شخصاً")
S("ruqya_portal_me", "`auth.uid()` ← ملف واحد، زيارات `shared` فقط", "سليم (S1: A لا يرى ملاحظة B ولا غير المشارَكة)")
S("saas_stats saas_stats2 saas_ai_summary saas_deadlines saas_fixes_admin saas_calib_issues saas_lifecycle_run saas_rotate_token saas_reply saas_ai_topup saas_ai_topup_video saas_fix_set saas_fix_del experts_admin_review experts_admin_status experts_admin_verify experts_admin_reset_key", "`is_saas_admin()` داخل الجسم (بلا aal)", "سليم لغير المزوّد (T2)؛ **F7** يعمل بـaal1 رغم MFA موثَّق")
S("saas_submit", "لا مصادقة. حدّ 12/ساعة للأصل و120/ساعة عالمياً. `origin` من العميل", "**ثغرة F3**: يستبدل بريد/هاتف عميل موجود، ينشئ مواقع active، يربط تذاكر بموقع غيره، ويُستنزف الحدّ")
S("saas_ticket_view saas_ticket_reply", "معرّف التذكرة UUID هو السرّ الوحيد", "مقبول (122 بت)؛ **F10** أي تسرّب للمعرّف = قراءة/كتابة (S2b)")
S("saas_site_status saas_site_by_host saas_site_ping saas_carrier_fixes", "عامة حسب origin/host؛ ترجع حالة الموقع ومقتطفات غير حساسة", "مقبول (تعداد المواقع ممكن بالنطاق)")
S("expert_register", "عامة؛ حدّ عالمي 30/ساعة", "**F6** يُستنزف بـ30 طلباً (S3)")
S("expert_contact", "بوابة «موقع مسجَّل» عبر `_ex_site(origin)`", "**ثغرة F4**: تُتجاوز بـsaas_submit؛ تُرجع واتساب الخبير (S2)")
S("expert_review expert_report", "بوابة موقع مسجَّل + شروط (اتصال سابق ≥48 ساعة)", "**F4** نفس تجاوز بوابة الموقع")
S("expert_me expert_update expert_pause expert_delete", "معرّف+مفتاح 244 بت (key_hash)، تبطئة ثابتة 0.4ث عند الخطأ", "سليم (S3)")
S("expert_get experts_search experts_categories", "عامة؛ بلا واتساب ولا مفتاح", "سليم")
S("customer_register", "حدّ 60/ساعة عالمي + `_rl_hit` 8/ساعة لكل IP + هاتف جزائري", "مقبول")
S("customer_login", "قفل 5 محاولات/10د **لكل هاتف** (تُرجع قيمة فيُحفظ العدّاد)", "مقبول؛ يتيح قفل ضحية (F6)")
S("customer_logout customer_me customer_update customer_link_order customer_my_gifts customer_claim_gift", "رمز جلسة 48 حرفاً مخزَّن بصمته 180 يوماً (`_cust_from_token`)", "سليم (S6: رمز خاطئ ⇒ unauthorized؛ حامل الرمز = صاحبه)")
S("submit_order", "عامة؛ حارس نموذج موقَّع/ IP/ قائمة حظر/ رمز زبون اختياري", "مقبول (V-01)")
S("track_order", "رقم التتبع فقط؛ حالة/ولاية/بلدية بلا اسم ولا هاتف", "سليم (S6)")
S("validate_promo", "كود+هاتف مرتبطان؛ عدّاد فشل **عام** 60/10د", "**F6** يُستنزف بـ60 كوداً خاطئاً فيُحجب الزبائن (S6b)")
S("ruqya_lookup", "حدّ IP 15/10د؛ 8 أرقام فأكثر؛ يعيد آخر 3 أرقام", "**F11** مُحدِّد وجود لاسم/هاتف مريض (S6)")
S("ruqya_book ruqya_config ruqya_taken", "عامة؛ تسعير خادمي؛ سقف الفترة 5؛ تحقق واتساب", "مقبول (ruqya خاص بأليسوم؛ **F9** خطر إنزالها بإعادة v01b)")
S("track_hit track_ping log_question public_viewers form_token", "عامة بمدخلات محدودة الطول", "سليم")
S("editor_ping editor_projects editor_project_create editor_project_rename editor_project_delete editor_design_save editor_design_load editor_versions editor_asset_grant", "مفتاح محرّر واحد (sha256) + تبطئة 0.3ث/فشل (لا تصاعد فعلي)", "**F5**: لا قفل ولا تصعيد (editor.fails=0)؛ قوة المفتاح هي الحماية الوحيدة")
S("can_upload", "يفحص منحة موقّتة 10د في editor.upload_grants", "سليم")
for fx in funcs:
    pass
frows, helper = [], []
for f in funcs:
    sig, sd, sp, a, u, pub, chk = [x.strip() for x in f[:7]]
    if "anon:X" not in a and "auth:X" not in u: continue
    base = re.sub(r"\(.*", "", sig).split(".")[-1]
    who = ("anon + " if "anon:X" in a else "") + "authenticated" + (" (عبر PUBLIC)" if "PUBLIC:X" in pub else "")
    if base in ov: prot, ver = ov[base]
    elif base.startswith("_") or sd == "invoker":
        helper.append((sig, who)); continue
    else: prot, ver = ("؟ — راجع", "؟")
    frows.append(f"| `{sig}` | {who} | {prot} | {ver} |")
open(f"{SC}/inventory-tables.md", "w", encoding="utf-8").write("\n".join(trows) + "\n")
open(f"{SC}/inventory-funcs.md", "w", encoding="utf-8").write("\n".join(frows) + "\n")
open(f"{SC}/inventory-helpers.txt", "w", encoding="utf-8").write("\n".join(f"{s} | {w}" for s, w in helper) + "\n")
open(f"{SC}/inventory-closed.txt", "w", encoding="utf-8").write(", ".join(closed) + "\n")
print(len(trows), "جدول بصلاحيات;", len(closed), "مغلق;", len(frows), "دالة موثّقة;", len(helper), "مساعدة")
unk = [r for r in frows if "؟" in r]; print("غير مصنّف:", len(unk)); [print(x[:90]) for x in unk]
