import { jsonParse } from "./util.js";
export class HttpError extends Error { constructor(status, code, message, fields = null, headers = {}) { super(message); this.status = status; this.code = code; this.fields = fields; this.headers = headers; } }
export const SEC_HEADERS = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store", "x-frame-options": "DENY" };
export const ok = (b, status = 200, headers = {}) => ({ status, headers: { "content-type": "application/json; charset=utf-8", ...SEC_HEADERS, ...headers }, body: JSON.stringify(b) });
export const raw = (body, type, status = 200, headers = {}) => ({ status, headers: { "content-type": type, ...SEC_HEADERS, ...headers }, body });
export const errBody = (e) => ({ error: { code: e.code, message: e.message, ...(e.fields ? { fields: e.fields } : {}) } });

/** راوتر مصغّر: pattern بمعاملات :name. الخيارات: auth, scope, limit:{key,max,win}, idem */
export class Router {
  constructor() { this.routes = []; }
  add(method, pattern, opts, handler) { this.routes.push({ method, re: new RegExp("^" + pattern.replace(/:([a-z_]+)/g, "(?<$1>[^/]+)") + "$"), opts: opts ?? {}, handler, pattern }); }
  get(p, o, h) { this.add("GET", p, o, h); } post(p, o, h) { this.add("POST", p, o, h); } put(p, o, h) { this.add("PUT", p, o, h); } delete(p, o, h) { this.add("DELETE", p, o, h); }
  match(method, path) {
    let pathHit = false;
    for (const r of this.routes) { const m = r.re.exec(path); if (!m) continue; pathHit = true; if (r.method === method) return { route: r, params: { ...m.groups } }; }
    return { route: null, pathHit };
  }
}
/** جسم الطلب: Uint8Array → نص/JSON آمن */
export function requestHelpers(bodyBytes) {
  const bytes = bodyBytes instanceof Uint8Array ? bodyBytes : new TextEncoder().encode(String(bodyBytes ?? ""));
  return { bytes, text: () => new TextDecoder().decode(bytes), json() { if (!bytes.length) return {}; const v = jsonParse(new TextDecoder().decode(bytes), undefined); if (v === undefined || v === null || typeof v !== "object" || Array.isArray(v)) throw new HttpError(400, "bad_json", "جسم الطلب يجب أن يكون JSON (كائناً)"); return v; } };
}
export function parseCookies(h) { const o = {}; for (const part of String(h ?? "").split(";")) { const i = part.indexOf("="); if (i > 0) o[part.slice(0, i).trim()] = part.slice(i + 1).trim(); } return o; }
