#!/usr/bin/env python3
"""قراءة صورة وصل CCP بـTesseract مع تجربة الاتجاهات الأربعة. تعمل محلياً بلا شبكة (الصور لا تغادر الجهاز).
الاستعمال: read.py <صورة> <A|B>   → JSON {text, confidence, rotation, mode}
المسار A: تدرّج رمادي + تكبير + CLAHE (psm 6).  المسار B: عتبة تكيّفية مختلفة + تكبير آخر (psm 4).
المساران ليسا مستقلين تماماً (المحرك نفسه)؛ الاستقلال الحقيقي يتطلب محرك رؤية مختلفاً — انظر docs/CCP-FORENSICS.md."""
import sys, json, re, subprocess, tempfile, os, time
import cv2, numpy as np

LABELS = [r"b[eé]n[eé]fici", r"versement", r"taxe", r"total", r"r[eé]f[eé]rence", r"donneur", r"adresse", r"re[cç]u de l"]

def prep(gray, mode, side):
    h, w = gray.shape; s = side / max(h, w)
    g = cv2.resize(gray, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC if s > 1 else cv2.INTER_AREA)
    if mode == "A":
        g = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(g); g = cv2.medianBlur(g, 3)
    else:
        g = cv2.GaussianBlur(g, (3, 3), 0); g = cv2.adaptiveThreshold(g, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 41, 12)
    return g

def rot(img, k): return np.rot90(img, k) if k else img

def tess(img, psm):
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f: p = f.name
    cv2.imwrite(p, np.ascontiguousarray(img))
    try:
        out = subprocess.run(["tesseract", p, "stdout", "-l", "fra+eng", "--psm", str(psm), "tsv"], capture_output=True, text=True, timeout=120).stdout
    finally: os.unlink(p)
    lines, confs = {}, []
    for ln in out.splitlines()[1:]:
        c = ln.split("\t")
        if len(c) < 12 or not c[11].strip(): continue
        try: conf = float(c[10])
        except ValueError: continue
        if conf < 0: continue
        lines.setdefault((c[2], c[3], c[4]), []).append(c[11]); confs.append(conf)
    text = "\n".join(" ".join(v) for v in lines.values())
    return text, (sum(confs) / len(confs) / 100 if confs else 0.0)

def score(text, conf):
    hits = sum(1 for l in LABELS if re.search(l, text, re.I)); return hits * 10 + conf * 5

_RAPID = None
def rapid(img_bgr):
    """PaddleOCR (ONNX، نماذج مضمّنة في الحزمة): محرك مختلف عن Tesseract. نعيد بناء الأسطر من الصناديق حسب الإحداثي الرأسي."""
    global _RAPID
    if _RAPID is None:
        from rapidocr_onnxruntime import RapidOCR; _RAPID = RapidOCR()
    res, _ = _RAPID(img_bgr)
    if not res: return "", 0.0
    # ميل السطور (منظور/ميلان الكاميرا): وسيط زوايا الحافة العليا للصناديق الأفقية، ثم تدوير الإحداثيات قبل تجميع الأسطر
    import math
    angs = [math.atan2(b[1][1] - b[0][1], b[1][0] - b[0][0]) for b, t, c in res if len(t) >= 4 and abs(math.atan2(b[1][1] - b[0][1], b[1][0] - b[0][0])) < 0.6]
    th = sorted(angs)[len(angs) // 2] if angs else 0.0; ct, st = math.cos(-th), math.sin(-th)
    items = []
    for box, txt, sc in res:
        cx = sum(p[0] for p in box) / 4; cy = sum(p[1] for p in box) / 4
        rx = cx * ct - cy * st; ry = cx * st + cy * ct; hh = max(p[1] for p in box) - min(p[1] for p in box)
        items.append((ry, min(hh, math.hypot(box[3][0] - box[0][0], box[3][1] - box[0][1])), rx, txt, float(sc)))
    items.sort(); rows, cur = [], [items[0]]
    for it in items[1:]:
        if abs(it[0] - cur[-1][0]) < 0.55 * max(it[1], cur[-1][1]): cur.append(it)
        else: rows.append(cur); cur = [it]
    rows.append(cur)
    text = "\n".join(" ".join(i[3] for i in sorted(r, key=lambda z: z[2])) for r in rows)
    return text, sum(i[4] for i in items) / len(items)

def main_rapid(path):
    t0 = time.time(); img = cv2.imread(path)
    if img is None: print(json.dumps({"text": "", "confidence": 0, "error": "decode"})); return
    best = None
    for k in range(4):
        t, c = rapid(np.ascontiguousarray(rot(img, k))); sc = score(t, c)
        if best is None or sc > best[0]: best = (sc, k, t, c)
    print(json.dumps({"text": best[2], "confidence": round(best[3], 3), "rotation": best[1] * 90, "mode": "R", "ms": int((time.time() - t0) * 1000)}))

def main():
    path, mode = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "A"
    if mode == "R": return main_rapid(path)
    t0 = time.time(); img = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    if img is None: print(json.dumps({"text": "", "confidence": 0, "error": "decode"})); return
    psm = 6 if mode == "A" else 4
    # مرحلة اختيار الاتجاه على نسخة صغيرة
    best = None
    for k in range(4):
        t, c = tess(prep(rot(img, k), mode, 1400), psm); sc = score(t, c)
        if best is None or sc > best[0]: best = (sc, k)
    k = best[1]; text, conf = tess(prep(rot(img, k), mode, 2200 if mode == "A" else 2600), psm)
    print(json.dumps({"text": text, "confidence": round(conf, 3), "rotation": k * 90, "mode": mode, "ms": int((time.time() - t0) * 1000)}))
main()
