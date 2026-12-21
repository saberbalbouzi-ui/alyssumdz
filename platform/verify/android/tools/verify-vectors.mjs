// تحقق مستقل (Node) من منطق التطبيق النقي: التوقيع، eid، تحليل المبالغ، بوابة الفلترة.
// لا يستورد شيفرة Kotlin؛ يعيد تنفيذ القواعد نفسها ويتحقق من نفس المتجهات المثبتة في الاختبارات.
// التشغيل: node android/tools/verify-vectors.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let fails = 0, passes = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else { fails++; console.error(`FAIL ${name}\n  got : ${JSON.stringify(got)}\n  want: ${JSON.stringify(want)}`); }
};

// ---------- التوقيع ----------
const sha256hex = (b) => crypto.createHash('sha256').update(b).digest('hex');
const sign = (secret, ts, nonce, body) => crypto.createHmac('sha256', secret).update(`${ts}.${nonce}.${sha256hex(body)}`).digest('hex');

const V = { secret: 's3cr3t-key', ts: '1760000000', nonce: '00112233445566778899aabbccddeeff', body: '{"events":[]}' };
const EXPECT_BODY_HASH = '24de1c4a19c43ad41b013f13dcd858c17b0daa7f33a53f19913e5b11366d1c2e';
const EXPECT_SIG = '6162a9931d0b62eb31cb90f0f66da0db84a118fb94fbfa2a8c182fc4e0809a7b';
eq('body sha256', sha256hex(V.body), EXPECT_BODY_HASH);
eq('signature', sign(V.secret, V.ts, V.nonce, V.body), EXPECT_SIG);
eq('empty body sha256', sha256hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');

// المتجه المذكور في docs/SIGNING-VECTOR.md يجب أن يطابق
const here = path.dirname(fileURLToPath(import.meta.url));
const doc = fs.readFileSync(path.join(here, '..', 'docs', 'SIGNING-VECTOR.md'), 'utf8');
eq('doc has signature', doc.includes(EXPECT_SIG), true);
eq('doc has body hash', doc.includes(EXPECT_BODY_HASH), true);

// ---------- eid ----------
const eid = (key, postTime) => {
  const h = crypto.createHash('sha256').update(`sabyor-verify-eid-v1|${key}|${postTime}`).digest().subarray(0, 16);
  h[6] = (h[6] & 0x0f) | 0x50; h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
};
const K = '0|com.google.android.apps.messaging|1234|null|10100';
const e1 = eid(K, 1760000000000);
eq('eid shape', /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(e1), true);
eq('eid deterministic', eid(K, 1760000000000), e1);
eq('eid differs on time', eid(K, 1760000000001) === e1, false);
eq('eid differs on key', eid(K + 'x', 1760000000000) === e1, false);
eq('eid vector', e1, '815800dd-a957-5869-84c1-b26ecc3c03c3');

// ---------- المبالغ ----------
const foldMap = { 'é':'e','è':'e','ê':'e','ë':'e','à':'a','â':'a','ä':'a','î':'i','ï':'i','ô':'o','ö':'o','ù':'u','û':'u','ü':'u','ç':'c','أ':'ا','إ':'ا','آ':'ا','ى':'ي','ة':'ه' };
const normDigits = (s) => [...s].map((c) => {
  const cp = c.codePointAt(0);
  if (cp >= 0x660 && cp <= 0x669) return String(cp - 0x660);
  if (cp >= 0x6f0 && cp <= 0x6f9) return String(cp - 0x6f0);
  if (cp === 0x66b) return '.'; if (cp === 0x66c) return ',';
  return c;
}).join('');
const fold = (s) => [...normDigits(s).toLowerCase()].map((c) => foldMap[c] ?? c).join('').replace(/[\u064B-\u065F\u0670\u0640]/g, '');
const NUM = '(?:\\d{1,3}(?:[ \\u00A0\\u202F.,\']\\d{3})+|\\d+)(?:[.,]\\d{1,2})?';
const AMOUNT_RE = new RegExp(`(?<![\\d.,])(${NUM})[\\s\\u00A0\\u202F]*(?:da|dzd|dz|دج|د\\.ج\\.?|دينار)(?!\\p{L})`, 'gu');
const CREDIT = ['credit', 'versement', 'virement recu', 'approvisionn', 'إيداع', 'دائن', 'تم شحن', 'تحويل وارد'];
const DEBIT = ['debit', 'retrait', 'prelevement', 'achat', 'سحب', 'خصم', 'مدين'];
const BAL = ['solde', 'balance', 'رصيد'];
function toMinor(raw) {
  const s = raw.replace(/[ \u00A0\u202F']/g, '');
  if (!s) return null;
  const lastSep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  let frac = '', intPart;
  if (lastSep >= 0) {
    const after = s.length - lastSep - 1;
    if (after === 1 || after === 2) { frac = s.slice(lastSep + 1); intPart = s.slice(0, lastSep); }
    else if (after === 3) intPart = s; else return null;
  } else intPart = s;
  const d = intPart.replace(/[.,]/g, '');
  if (!d || d.length > 12 || !/^\d+$/.test(d)) return null;
  const v = BigInt(d) * 100n + BigInt((frac + '00').slice(0, 2));
  return v > 0n ? Number(v) : null;
}
function parseCredit(text, hints = []) {
  const t = fold(text);
  let end = -1;
  for (const w of [...CREDIT, ...hints.map(fold).filter((x) => x.length >= 3)].map(fold)) {
    const i = t.indexOf(w);
    if (i >= 0 && (end < 0 || i + w.length < end)) end = i + w.length;
  }
  if (end < 0) return null;
  if (DEBIT.some((w) => t.includes(fold(w)))) return null;
  const cands = [...t.matchAll(AMOUNT_RE)].filter((m) => !BAL.some((b) => t.slice(Math.max(0, m.index - 14), m.index).includes(b)));
  const chosen = cands.find((m) => m.index >= end) ?? (cands.length === 1 ? cands[0] : null);
  return chosen ? toMinor(chosen[1]) : null;
}
const AMOUNTS = [
  ['Votre compte a été crédité de 1 500,00 DA', 150000],
  ['Votre compte CCP a été crédité de 1.500,00 DZD le 12/05', 150000],
  ['Votre compte a été crédité de 1500 DA', 150000],
  ['Votre compte a été crédité de 12 345,67 DA. Solde: 99 000,00 DA', 1234567],
  ['Solde: 99 000,00 DA. Votre compte a été crédité de 250,50 DA', 25050],
  ['تم إيداع ١٬٥٠٠٫٠٠ دج في حسابك', 150000],
  ['تم إيداع ٢٥٠٠ دج في حسابكم', 250000],
  ['Credit de 1,500.00 DA', 150000],
  ['crédité de 1\u00A0500,00\u00A0DA', 150000],
  ['Votre compte a été crédité de 1.500 DA', 150000],
  ['Votre compte a été débité de 1 500,00 DA', null],
  ['Votre compte a été crédité', null],
  ['Code de vérification 123456, crédit', null],
  ['Rendez-vous demain à 10h', null],
  ['Votre solde est de 5 000,00 DA crédit disponible', null],
  ['crédité de 0,00 DA', null],
];
for (const [t, want] of AMOUNTS) eq(`amount: ${t}`, parseCredit(t), want);
eq('server hint', parseCredit('Encaissement de 700,00 DA', ['Encaissement']), 70000);

// ---------- الفلترة ----------
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]/gu, '');
const PATS = ['ECCP', 'AlgeriePoste', 'Algérie Poste', 'CCP'];
const senderOk = (title, pats = PATS) => { const t = norm(title); return !!t && pats.some((p) => { const n = norm(p); return n.length >= 2 && t.includes(n); }); };
eq('sender ECCP', senderOk('ECCP'), true);
eq('sender Algérie Poste', senderOk('Algérie  Poste'), true);
eq('sender algerieposte', senderOk('ALGERIEPOSTE'), true);
eq('sender friend', senderOk('Ahmed'), false);
eq('sender empty', senderOk(''), false);
eq('sender custom', senderOk('Djezzy', ['Djezzy']), true);

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
