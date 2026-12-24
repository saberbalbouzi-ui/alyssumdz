/** غلاف رفيع على D1. batch = معاملة ذرية (كل الأوامر أو لا شيء)، ويعيد meta لكل أمر. */
export class DB {
  constructor(d1) { this.d1 = d1; }
  stmt(sql, a) { return this.d1.prepare(sql).bind(...a); }
  async one(sql, ...a) { return (await this.stmt(sql, a).first()) ?? null; }
  async all(sql, ...a) { return (await this.stmt(sql, a).all()).results ?? []; }
  async run(sql, ...a) { const r = await this.stmt(sql, a).run(); return { id: r.meta?.last_row_id ?? 0, changes: r.meta?.changes ?? 0 }; }
  async val(sql, ...a) { const r = await this.one(sql, ...a); return r ? Object.values(r)[0] : null; }
  /** [[sql, ...args], ...] ← مصفوفة {id, changes}. أي فشل (مثلاً UNIQUE) يتراجع عن الكل ويرمي. */
  async batch(list) {
    if (typeof this.d1.batch !== "function") throw new Error("d1.batch مطلوب للعمليات الذرية");
    const res = await this.d1.batch(list.map(([sql, ...a]) => this.stmt(sql, a)));
    return res.map((r) => ({ id: r.meta?.last_row_id ?? 0, changes: r.meta?.changes ?? 0 }));
  }
  static isUnique(e) { return /UNIQUE|constraint failed/i.test(String(e?.message || e)); }
}
