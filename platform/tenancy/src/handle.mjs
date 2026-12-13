/* المقبض الافتراضي للحساب: user001، user002 … (تسلسل قاعدة بيانات لا max+1). منطق نقي بلا قاعدة. */
export const HANDLE_PREFIX = "user";
export const HANDLE_MIN_DIGITS = 3;

/** يحوّل رقم التسلسل إلى مقبض: 1 → user001 ، 1000 → user1000. */
export function formatHandle(n) {
  if (!Number.isInteger(n) || n < 1) throw new RangeError("handle sequence must be a positive integer");
  return HANDLE_PREFIX + String(n).padStart(HANDLE_MIN_DIGITS, "0");
}

/** يعيد الرقم من مقبض افتراضي، أو null إن لم يكن بصيغة user<digits>. */
export function parseHandle(h) {
  const m = /^user(\d{3,})$/.exec(String(h || "").toLowerCase());
  return m ? Number(m[1]) : null;
}

/** مولّد تسلسل قابل للحقن (يحاكي sequence في القاعدة: ذرّي، بفجوات ممكنة، بلا إعادة استعمال). */
export function makeSequence(start = 0) {
  let cur = start;
  return { next: () => ++cur, peek: () => cur };
}

/** يتجاوز المقابض المحجوزة يدوياً (مثلاً إن أُخذ user005 باسم موقع) ويعيد أول مقبض حر. */
export function allocateHandle(seq, isTaken) {
  for (let i = 0; i < 1000; i++) {
    const h = formatHandle(seq.next());
    if (!isTaken(h)) return h;
  }
  throw new Error("handle_allocation_exhausted");
}
