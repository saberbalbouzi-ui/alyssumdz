#!/usr/bin/env python3
"""شعار Sabyor وأيقونته: يولّد lp/saber-digital-pro/assets/brand/* من brand/src/{logo,icon}.png (مقدَّمان من صاحب المتجر).
logo.png = الكلمة الشعارية على خلفية سوداء ← تُزال الخلفية بإعادة بناء الشفافية من السطوع (ألفا = أعلى قناة، واللون = القناة/الألفا) فيبقى الأبيض والليموني
كما هما بلا حواف سوداء، ويُقصّ توهّج الزاوية العليا اليسرى (ليس من الشعار). icon.png = مربع مستدير ← تُزال الزوايا السوداء خارجه بملء من الأطراف.
التشغيل: python3 scripts/sabyor/make-brand.py   (ثم build.py لأن الصفحات تشير إلى الملفات)."""
import pathlib, collections
from PIL import Image
HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent.parent / "lp" / "saber-digital-pro" / "assets" / "brand"

def logo():
    im = Image.open(HERE / "brand/src/logo.png").convert("RGB"); w, h = im.size
    px = im.load(); out = Image.new("RGBA", (w, h)); op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]; a = max(r, g, b)
            if a < 10: continue
            k = 255.0 / a; op[x, y] = (min(255, round(r * k)), min(255, round(g * k)), min(255, round(b * k)), a)
    # أكبر المكوّنات المتصلة بالقرب من الوسط = الشعار؛ التوهّج في الزاوية يُحذف
    al = out.getchannel("A"); big = al.point(lambda v: 255 if v > 60 else 0)
    bp = big.load(); seen = set(); comps = []
    for y in range(0, h):
        for x in range(0, w):
            if bp[x, y] and (x, y) not in seen:
                q = collections.deque([(x, y)]); seen.add((x, y)); pts = []
                while q:
                    cx, cy = q.popleft(); pts.append((cx, cy))
                    for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h and bp[nx, ny] and (nx, ny) not in seen: seen.add((nx, ny)); q.append((nx, ny))
                comps.append(pts)
    keep = set(); H = 0
    for pts in comps:
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        cornerGlow = min(xs) < 6 and min(ys) < 6
        if len(pts) > 40 and not cornerGlow: keep.update(pts)
    lp = out.load()
    for y in range(h):
        for x in range(w):
            if lp[x, y][3] and (x, y) not in keep:
                # قرب مكوّن محفوظ (هالة ناعمة): نُبقي البكسل إن كان ضمن 3px منه
                near = any((x + dx, y + dy) in keep for dx in range(-3, 4) for dy in range(-3, 4))
                if not near: lp[x, y] = (0, 0, 0, 0)
    bb = out.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox()
    pad = 6; bb = (max(0, bb[0] - pad), max(0, bb[1] - pad), min(w, bb[2] + pad), min(h, bb[3] + pad))
    return out.crop(bb)

def icon():
    im = Image.open(HERE / "brand/src/icon.png").convert("RGB"); w, h = im.size
    px = im.load(); outside = Image.new("L", (w, h), 0); op = outside.load(); q = collections.deque()
    for s in [(0,0),(w-1,0),(0,h-1),(w-1,h-1),(w//2,0),(w//2,h-1),(0,h//2),(w-1,h//2)]: q.append(s); op[s] = 255
    while q:
        x, y = q.popleft()
        for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and not op[nx, ny] and max(px[nx, ny]) <= 5: op[nx, ny] = 255; q.append((nx, ny))
    from PIL import ImageFilter
    alpha = outside.point(lambda v: 0 if v else 255).filter(ImageFilter.GaussianBlur(1.2))
    rgba = im.convert("RGBA"); rgba.putalpha(alpha)
    bb = alpha.point(lambda v: 255 if v > 20 else 0).getbbox()
    return rgba.crop(bb), im.crop(bb)

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    lg = logo(); print("logo", lg.size)
    for hgt, name in ((90, "sabyor-logo.webp"), (180, "sabyor-logo@2x.webp")):
        r = lg.resize((round(lg.width * hgt / lg.height), hgt), Image.LANCZOS); r.save(OUT / name, "WEBP", quality=92, method=6); print(name, r.size)
    lg.save(OUT / "sabyor-logo.png", optimize=True)
    ic, sq = icon(); print("icon", ic.size)
    for s, n in ((512, "icon-512.png"), (192, "icon-192.png"), (96, "icon-96.png"), (48, "icon-48.png"), (32, "icon-32.png")):
        ic.resize((s, s), Image.LANCZOS).save(OUT / n, optimize=True)
    sq.resize((180, 180), Image.LANCZOS).save(OUT / "apple-touch-icon.png", optimize=True)   # بلا شفافية: iOS يدوّر الزوايا بنفسه
    ic.resize((48, 48), Image.LANCZOS).save(OUT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    for p in sorted(OUT.iterdir()): print(p.name, p.stat().st_size)
