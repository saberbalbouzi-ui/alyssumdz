import { Tally } from "./_harness.mjs";
import { compareNames, normalizeName, crossScriptConsistent, validateFullName, scriptOf } from "../src/ccp/forensics/names.js";
const t = Tally("names");
const L = (a, b) => compareNames(a, b).level;
// تطابق شكلي مقبول
t.eq("case + accents", L("Amine BELHADJ", "amine belhadj"), "exact");
t.eq("order swap (NOM PRENOM)", L("Mohamed Amine Belhadj", "BELHADJ MOHAMED AMINE"), "exact");
t.eq("double letters Mohammed = Mohamed", L("Mohamed Benali", "MOHAMMED BENALI"), "exact");
t.eq("particles glued: Ben Ali = Benali", L("Karim Ben Ali", "KARIM BENALI"), "exact");
t.eq("Abd el Kader = Abdelkader", L("Abd El Kader Slimani", "ABDELKADER SLIMANI"), "exact");
t.eq("Youcef = Youssef", L("Youcef Hamdi", "YOUSSEF HAMDI"), "exact");
t.eq("punctuation/apostrophe", L("Aït Ahmed Said", "AIT-AHMED SAID"), "exact");
t.eq("accents é è ï", L("Hélène Benâli", "HELENE BENALI"), "exact");
t.eq("Arabic diacritics + alef forms", L("أحمد بن عليّ", "احمد بن علي"), "exact");
t.eq("Arabic ben glued", L("محمد بن علي", "محمد بنعلي"), "exact");
// ليس تطابقاً: اسم آخر / قريب / ناقص / زائد
t.eq("different person → mismatch", L("Karim Benali", "SALIM HAMDI"), "mismatch");
t.eq("family member (father) → mismatch", L("Karim Benali", "AHMED BENALI"), "mismatch");
t.eq("brother with other first name → mismatch", L("Karim Benali", "RACHID BENALI"), "mismatch");
t.ok("missing middle name is NOT exact", L("Mohamed Amine Belhadj", "MOHAMED BELHADJ") !== "exact");
t.ok("extra word is NOT exact", L("Mohamed Belhadj", "MOHAMED AMINE BELHADJ") !== "exact");
t.eq("Benaly = Benali (y/i formal variant)", L("Karim Benali", "KARIM BENALY"), "exact"); t.ok("one different consonant is NOT exact", L("Karim Benali", "KARIM BENAKI") !== "exact");
t.ok("near never equals exact (Salim vs Salam)", L("Salim Hamdi", "SALAM HAMDI") !== "exact");
// قراءة مشكوك فيها (OCR) → near لا يُقبل
t.eq("OCR 0/O confusion → near (recapture, not accept)", L("Omar Boudiaf", "0MAR BOUDIAF"), "near");
t.eq("OCR rn/m confusion → near", L("Samir Hamdi", "SARNIR HAMDI"), "near");
t.eq("one wrong char in long name → near", L("Abdelhamid Kerroum", "ABDELHAMID KERROUN"), "near");
t.eq("completely other name stays mismatch", L("Abdelhamid Kerroum", "NADIA BOUZID"), "mismatch");
// غير قابل للمقارنة
t.eq("different scripts → unknown (never accepted)", L("محمد الأمين", "MOHAMED AMINE"), "unknown");
t.eq("empty → unknown", L("", "KARIM BENALI"), "unknown");
// بوابة الإدخال
t.ok("cross-script gate: محمد الأمين ↔ Mohamed El Amine", crossScriptConsistent("محمد الأمين", "Mohamed El Amine"));
t.ok("cross-script gate: سليم حمدي ↔ Salim Hamdi", crossScriptConsistent("سليم حمدي", "Salim Hamdi"));
t.ok("cross-script gate rejects other person", !crossScriptConsistent("سليم حمدي", "Karim Benali"));
t.ok("cross-script gate: جمال بوزيد ↔ Djamel Bouzid", crossScriptConsistent("جمال بوزيد", "Djamel Bouzid"));
t.ok("validateFullName", validateFullName("Karim Benali").ok && validateFullName("كريم بن علي").ok && !validateFullName("Karim").ok && !validateFullName("Karim 123 Ali").ok && !validateFullName("كريم Benali").ok);
t.eq("scriptOf", [scriptOf("abc"), scriptOf("عربي"), scriptOf("a ع"), scriptOf("12")].join(), "lat,ar,mixed,none");
t.eq("normalizeName stable", normalizeName("  Ben   Ali  KARIM "), normalizeName("karim benali"));
t.done();
