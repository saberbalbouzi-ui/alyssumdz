import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import meta from "../public/meta.json";
import timing from "./timing.json";

/* ====== أبعاد ====== */
const PH_W = 610, BEZ = 15, SC_W = PH_W - BEZ * 2, SC_H = Math.round(SC_W * 844 / 390), PH_H = SC_H + BEZ * 2;
const PH_X = (1080 - PH_W) / 2, PH_Y = 300, K = SC_W / 390;             // K: بكسل الشاشة لكل بكسل CSS
const GOLD = "#f0c96a", GREEN = "#0f9d58", DEEP = "#062d1c";
const AR = (n: number) => String(n);
const ease = Easing.bezier(0.22, 1, 0.36, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/* ====== المشاهد (بالإطارات، 30fps) ====== */
type Sc = { id: string; dur: number; n?: number; head: string; sub?: string };
const T: any = timing;
const BASE: Omit<Sc, "dur">[] = [
  { id: "intro", head: "متابعة الحالة", sub: "برنامجك العلاجي اليومي في صفحة واحدة" },
  { id: "link", n: 1, head: "رابط خاص باسمك" },
  { id: "howto", n: 2, head: "طريقة الاستعمال في الأعلى" },
  { id: "stages", n: 3, head: "مراحل اليوم بالترتيب" },
  { id: "mark", n: 4, head: "اضغط «تمّت» وسجّل ساعتك" },
  { id: "comment", n: 5, head: "أعراض أو استفسار؟" },
  { id: "score", n: 6, head: "درجتك تُحسب آلياً" },
  { id: "submit", n: 7, head: "في آخر اليوم" },
  { id: "shop", n: 8, head: "متجر مصغّر في الصفحة" },
  { id: "sheikh", n: 9, head: "والشيخ يتابع من هاتفه" },
  { id: "install", n: 10, head: "ثبّتها على هاتفك" },
  { id: "outro", head: "ابدأ رحلتك اليوم", sub: "اطلب باقتك وستصلك صفحة متابعتك الخاصة" },
];
const SCENES: Sc[] = BASE.map((b) => ({ ...b, dur: T[b.id].dur }));
const OD: Record<string, number> = { intro: 125, link: 165, howto: 120, stages: 150, mark: 215, comment: 170, score: 110, submit: 80, shop: 245, sheikh: 200, install: 95, outro: 140 };
const START: Record<string, number> = {}; let acc = 0; SCENES.forEach((s) => { START[s.id] = acc; acc += s.dur; });
export const TOTAL = acc;

/* ====== خلفية ====== */
const Star: React.FC<{ s: number }> = ({ s }) => (
  <svg width={s} height={s} viewBox="0 0 100 100"><g fill="none" stroke="rgba(240,201,106,.16)" strokeWidth="1.2"><rect x="18" y="18" width="64" height="64" /><rect x="18" y="18" width="64" height="64" transform="rotate(45 50 50)" /><circle cx="50" cy="50" r="20" /></g></svg>
);
const Bg: React.FC = () => {
  const f = useCurrentFrame();
  const hue = interpolate(f, [0, TOTAL], [0, 22]);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(120% 70% at 50% 0%, hsl(${152 + hue},62%,22%) 0%, ${DEEP} 60%, #031a10 100%)` }}>
      <AbsoluteFill style={{ opacity: .9, transform: `translateY(${(f * 0.35) % 160}px)` }}>
        <div style={{ position: "absolute", inset: -160, display: "grid", gridTemplateColumns: "repeat(7,160px)", gridAutoRows: "160px" }}>
          {Array.from({ length: 98 }).map((_, i) => <Star key={i} s={160} />)}
        </div>
      </AbsoluteFill>
      {[0, 1, 2, 3].map((i) => {
        const x = 540 + Math.sin(f / 60 + i * 1.7) * 420, y = 420 + i * 380 + Math.cos(f / 75 + i) * 70;
        return <div key={i} style={{ position: "absolute", left: x - 260, top: y - 260, width: 520, height: 520, borderRadius: "50%", background: `radial-gradient(circle, rgba(${i % 2 ? "240,201,106" : "15,157,88"},.20), transparent 68%)`, filter: "blur(10px)" }} />;
      })}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,.0) 62%, rgba(0,0,0,.45) 100%)" }} />
    </AbsoluteFill>
  );
};

/* ====== نص الشرح ====== */
const Caption: React.FC<{ sc: Sc; local: number }> = ({ sc, local }) => {
  const { fps } = useVideoConfig();
  const inn = spring({ frame: local, fps, config: { damping: 18, stiffness: 110 } });
  const out = interpolate(local, [sc.dur - 14, sc.dur - 2], [1, 0], clamp);
  const subIn = interpolate(local, [10, 30], [0, 1], clamp);
  const big = sc.id === "intro" || sc.id === "outro";
  return (
    <div style={{ position: "absolute", top: big ? 70 : 56, left: 50, right: 50, textAlign: "center", direction: "rtl", opacity: out, transform: `translateY(${(1 - inn) * 46}px)`, fontFamily: "Cairo" }}>
      {sc.n ? (
        <div style={{ display: "inline-flex", alignItems: "center", gap: 14, background: "rgba(240,201,106,.14)", border: "2px solid rgba(240,201,106,.55)", color: GOLD, borderRadius: 999, padding: "4px 24px 4px 20px", fontWeight: 800, fontSize: 30, marginBottom: 10 }}>
          <span style={{ background: GOLD, color: DEEP, width: 40, height: 40, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 26, fontWeight: 900 }}>{AR(sc.n)}</span>
          <span>الخطوة</span>
        </div>
      ) : null}
      <div style={{ color: "#fff", fontWeight: 900, fontSize: big ? 100 : 66, lineHeight: 1.15, whiteSpace: "nowrap", textShadow: "0 6px 30px rgba(0,0,0,.45)" }}>{sc.head}</div>
      {sc.sub ? <div style={{ color: "rgba(255,255,255,.92)", fontWeight: 600, fontSize: big ? 40 : 34, lineHeight: 1.45, marginTop: 8, opacity: subIn, transform: `translateY(${(1 - subIn) * 18}px)` }}>{sc.sub}</div> : null}
    </div>
  );
};

/* ====== الهاتف ====== */
const Screen: React.FC<{ src: string; scrollCss?: number; o?: number; sc?: number; origin?: string }> = ({ src, scrollCss = 0, o = 1, sc = 1, origin = "50% 50%" }) => (
  <div style={{ position: "absolute", inset: 0, opacity: o, transform: `scale(${sc})`, transformOrigin: origin, overflow: "hidden" }}>
    <Img src={staticFile(src)} style={{ position: "absolute", left: 0, top: -scrollCss * K, width: SC_W, height: "auto", display: "block" }} />
  </div>
);
const Tap: React.FC<{ x: number; y: number; at: number }> = ({ x, y, at }) => {
  const f = useCurrentFrame(), t = f - at;
  if (t < -8 || t > 26) return null;
  const appear = interpolate(t, [-8, 0], [0, 1], clamp), ring = interpolate(t, [0, 24], [0, 1], clamp);
  return (
    <div style={{ position: "absolute", left: x * K, top: y * K, pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: -70, top: -70, width: 140, height: 140, borderRadius: "50%", border: `5px solid ${GOLD}`, opacity: (1 - ring) * (t >= 0 ? 1 : 0), transform: `scale(${.35 + ring * 1.1})` }} />
      <div style={{ position: "absolute", left: -26, top: -26 + (1 - appear) * 40, width: 52, height: 52, borderRadius: "50%", background: "rgba(255,255,255,.88)", boxShadow: "0 8px 24px rgba(0,0,0,.35), 0 0 0 8px rgba(240,201,106,.35)", opacity: appear * (t > 14 ? interpolate(t, [14, 22], [1, 0], clamp) : 1), transform: `scale(${t >= 0 && t < 6 ? .82 : 1})` }} />
    </div>
  );
};
const Phone: React.FC<{ children: React.ReactNode; enter: number; leave?: number; exitAt?: number }> = ({ children, enter, leave = 0, exitAt = 99999 }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const inn = spring({ frame: f - enter, fps, config: { damping: 16, stiffness: 90 } });
  const out = interpolate(f, [exitAt, exitAt + 26], [0, 1], { ...clamp, easing: ease });
  const y = (1 - inn) * 900 + out * 1650;
  const drift = Math.sin(f / 38) * 10, rot = Math.sin(f / 70) * 1.6;
  return (
    <div style={{ position: "absolute", left: PH_X, top: PH_Y, width: PH_W, height: PH_H, transform: `translateY(${y + drift}px) rotate(${rot}deg) perspective(1800px) rotateY(${Math.sin(f / 90) * 3}deg)`, transformOrigin: "50% 70%", filter: "drop-shadow(0 60px 70px rgba(0,0,0,.55))" }}>
      <div style={{ position: "absolute", inset: 0, borderRadius: 104, background: "linear-gradient(145deg,#3a3d3f,#0b0c0d 45%,#2a2c2e)", boxShadow: "inset 0 0 0 3px rgba(255,255,255,.12)" }} />
      <div style={{ position: "absolute", left: BEZ, top: BEZ, width: SC_W, height: SC_H, borderRadius: 88, overflow: "hidden", background: "#f4f7f5" }}>
        {children}
        <div style={{ position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)", width: 120, height: 34, borderRadius: 20, background: "#050505" }} />
        <div style={{ position: "absolute", inset: 0, borderRadius: 88, boxShadow: "inset 0 0 40px rgba(255,255,255,.05)", pointerEvents: "none" }} />
      </div>
    </div>
  );
};

/* ====== مدّ الشاشة بحسب المشهد ====== */
const ph = (n: number) => `s${String(n).padStart(2, "0")}`;
const fade = (f: number, a: number, d = 6) => interpolate(f, [a, a + d], [0, 1], clamp);
const M: any = meta;

const Content: React.FC<{ id: string; f: number; dur: number }> = ({ id, f, dur }) => {
  const S = dur / OD[id];
  switch (id) {
    case "intro": return <Screen src="s01-top.png" sc={1 + interpolate(f, [0, 125 * S], [0.04, 0], clamp)} />;
    case "link": {
      const sc1 = interpolate(f, [0, 150 * S], [0, M.howto.pageY - 40], { ...clamp, easing: Easing.inOut(Easing.cubic) });
      return <Screen src="full-before.png" scrollCss={Math.max(0, sc1 - 0)} />;
    }
    case "howto": return <Screen src="s02-howto.png" sc={1 + interpolate(f, [0, 120 * S], [0, 0.05], clamp)} origin="50% 30%" />;
    case "stages": {
      const y = interpolate(f, [0, 140 * S], [M.day.pageY - 20, M.honey.pageY - 150], { ...clamp, easing: Easing.inOut(Easing.cubic) });
      return <Screen src="full-before.png" scrollCss={y} />;
    }
    case "mark": return (<>
      <Screen src="s04-fajr-before.png" />
      <Screen src="s05-fajr-open.png" o={fade(f, 52 * S)} />
      <Screen src="s06-fajr-done.png" o={fade(f, 118 * S)} />
      <Screen src="s07-next-open.png" o={fade(f, 172 * S)} />
      <Tap x={M.tapDone.x} y={M.tapDone.y} at={44 * S} />
      <Tap x={M.tapSave.x} y={M.tapSave.y} at={110 * S} />
    </>);
    case "comment": return (<>
      <Screen src="s06-fajr-done.png" />
      <Screen src="s08-comment.png" o={fade(f, 40 * S)} />
      <Screen src="s09-comment-sent.png" o={fade(f, 120 * S)} />
      <Tap x={M.tapCm.x} y={M.tapCm.y} at={32 * S} />
      <Tap x={M.tapSend.x} y={M.tapSend.y} at={112 * S} />
    </>);
    case "score": return <Screen src="s10-progress.png" sc={1 + interpolate(f, [0, 110 * S], [0, 0.04], clamp)} origin="50% 25%" />;
    case "submit": return <Screen src="s11-submit.png" />;
    case "shop": return (<>
      <Screen src="s12-shop-offer.png" />
      <Screen src="s13-shop-cart.png" o={fade(f, 55 * S)} />
      <Screen src="s14-checkout.png" o={fade(f, 105 * S)} />
      <Screen src="s15-checkout-filled.png" o={fade(f, 150 * S)} />
      <Screen src="s16-checkout-sum.png" o={fade(f, 198 * S)} />
      <Tap x={M.tapAdd.x} y={M.tapAdd.y} at={47 * S} />
      <Tap x={M.tapCart.x} y={M.tapCart.y} at={97 * S} />
    </>);
    case "sheikh": return (<>
      <Screen src="s17-sheikh-list.png" />
      <Screen src="s18-sheikh-day.png" o={fade(f, 50 * S)} />
      <Screen src="s19-sheikh-comment.png" o={fade(f, 100 * S)} />
      <Screen src="s20-sheikh-reply.png" o={fade(f, 150 * S)} />
    </>);
    case "install": return <Screen src="s21-install.png" sc={1 + interpolate(f, [0, 95 * S], [0, 0.04], clamp)} origin="50% 85%" />;
    case "outro": return <Screen src="s01-top.png" />;
    default: return null;
  }
};

/* ====== شارات مساعدة ====== */
const Chip: React.FC<{ f: number; at: number; text: string; top: number }> = ({ f, at, text, top }) => {
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - at, fps, config: { damping: 14, stiffness: 120 } });
  if (f < at) return null;
  return <div style={{ position: "absolute", left: 0, right: 0, top, display: "flex", justifyContent: "center", transform: `scale(${s})`, opacity: s }}>
    <div style={{ direction: "rtl", fontFamily: "Cairo", fontWeight: 800, fontSize: 38, color: DEEP, background: "linear-gradient(135deg,#f6dc8e,#e0b34a)", borderRadius: 999, padding: "12px 34px", boxShadow: "0 14px 40px rgba(0,0,0,.4)" }}>{text}</div>
  </div>;
};

const Outro: React.FC<{ f: number }> = ({ f }) => {
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - 40, fps, config: { damping: 16 } });
  return <div style={{ position: "absolute", left: 60, right: 60, top: 560, textAlign: "center", direction: "rtl", fontFamily: "Cairo", transform: `scale(${.7 + s * .3})`, opacity: s }}>
    <div style={{ display: "inline-block", background: "linear-gradient(135deg,#f6dc8e,#e0b34a)", color: DEEP, fontWeight: 900, fontSize: 64, padding: "26px 64px", borderRadius: 999, boxShadow: "0 20px 60px rgba(0,0,0,.45)" }}>الرقية الشرعية · أليسوم</div>
    <div style={{ marginTop: 34, color: "#fff", fontWeight: 700, fontSize: 46, lineHeight: 1.6 }}>اطلب باقة «الأدوية الأربعة» أو «الباقة الكاملة»<br />وستصلك صفحة متابعتك باسمك</div>
    <div style={{ marginTop: 28, color: GOLD, fontWeight: 800, fontSize: 52, letterSpacing: 1, direction: "ltr" }}>alyssumdz.com</div>
    <div style={{ marginTop: 40, color: "rgba(255,255,255,.7)", fontWeight: 600, fontSize: 32 }}>شفى الله كل مريض ومريضة</div>
  </div>;
};

/* ====== الترجمة السفلية (sous-titrage) ====== */
const Subs: React.FC<{ id: string }> = ({ id }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const list: { text: string; s: number; e: number }[] = (T[id] && T[id].subs) || [];
  const cur = list.find((x) => f >= x.s - 2 && f < x.e + 4);
  if (!cur) return null;
  const a = spring({ frame: f - cur.s, fps, config: { damping: 20, stiffness: 160 } });
  const words = cur.text.split(" ");
  const prog = interpolate(f, [cur.s, cur.e], [0, words.length], clamp);
  return (
    <div style={{ position: "absolute", left: 50, right: 50, bottom: 118, display: "flex", justifyContent: "center", opacity: Math.min(1, a * 1.4), transform: `translateY(${(1 - a) * 22}px)` }}>
      <div style={{ direction: "rtl", textAlign: "center", fontFamily: "Cairo", fontWeight: 800, fontSize: 56, lineHeight: 1.45, color: "#fff", background: "rgba(3,22,13,.78)", border: "2.5px solid rgba(240,201,106,.65)", borderRadius: 34, padding: "14px 36px", maxWidth: 980, boxShadow: "0 18px 50px rgba(0,0,0,.5)", textShadow: "0 2px 8px rgba(0,0,0,.6)" }}>
        {words.map((w, k) => <span key={k} style={{ color: k < Math.floor(prog) + 1 ? "#fff" : "rgba(255,255,255,.55)", marginInline: 7, display: "inline-block" }}>{w}</span>)}
      </div>
    </div>
  );
};

/* ====== المؤثرات الصوتية (نقرات وهمسات فقط، بلا لحن) ====== */
const Sfx: React.FC<{ file: string; at: number; vol?: number }> = ({ file, at, vol = 0.5 }) => (
  <Sequence from={Math.max(0, Math.round(at))} layout="none"><Audio src={staticFile("audio/" + file)} volume={vol} /></Sequence>
);
const SceneSfx: React.FC<{ id: string; dur: number }> = ({ id, dur }) => {
  const S = dur / OD[id];
  const q = (file: string, at: number, vol?: number) => <Sfx key={file + at} file={file} at={at} vol={vol} />;
  const common = [q("swish.wav", 0, 0.45)];
  switch (id) {
    case "intro": return <>{q("whoosh.wav", 4, 0.55)}</>;
    case "link": return <>{common}{q("swish.wav", 20 * S, 0.3)}{q("pop.wav", 46 * S, 0.35)}</>;
    case "howto": return <>{common}</>;
    case "stages": return <>{common}{q("swish.wav", 14 * S, 0.3)}</>;
    case "mark": return <>{common}{q("tap.wav", 44 * S, 0.9)}{q("tap.wav", 110 * S, 0.9)}{q("swish.wav", 118 * S, 0.3)}</>;
    case "comment": return <>{common}{q("tap.wav", 32 * S, 0.9)}{q("tap.wav", 112 * S, 0.9)}{q("swish.wav", 118 * S, 0.3)}</>;
    case "score": return <>{common}{q("pop.wav", 30 * S, 0.4)}</>;
    case "submit": return <>{common}</>;
    case "shop": return <>{common}{q("tap.wav", 47 * S, 0.9)}{q("pop.wav", 52 * S, 0.35)}{q("tap.wav", 97 * S, 0.9)}{q("swish.wav", 104 * S, 0.3)}{q("pop.wav", 20 * S, 0.35)}</>;
    case "sheikh": return <>{common}{q("swish.wav", 50 * S, 0.25)}{q("swish.wav", 100 * S, 0.25)}{q("swish.wav", 150 * S, 0.25)}</>;
    case "install": return <>{common}{q("pop.wav", 20 * S, 0.4)}</>;
    case "outro": return <>{q("whoosh.wav", 0, 0.5)}{q("pop.wav", 40, 0.4)}</>;
    default: return null;
  }
};

export const Promo: React.FC = () => {
  const f = useCurrentFrame();
  const fontCss = `@font-face{font-family:Cairo;font-weight:200 1000;src:url(${staticFile("cairo-arabic.woff2")}) format('woff2');unicode-range:U+0600-06FF,U+0750-077F,U+08A0-08FF,U+FB50-FDFF,U+FE70-FEFF,U+200C-200F,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF;}@font-face{font-family:Cairo;font-weight:200 1000;src:url(${staticFile("cairo-latin.woff2")}) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}`;
  const prog = interpolate(f, [0, TOTAL], [0, 1]);
  const D = (id: string) => SCENES.find((x) => x.id === id)!.dur;
  return (
    <AbsoluteFill style={{ fontFamily: "Cairo" }}>
      <style>{fontCss}</style>
      <Bg />
      <Phone enter={6} exitAt={START["outro"] - 24}>
        {SCENES.map((sc) => (
          <Sequence key={sc.id} from={START[sc.id]} durationInFrames={sc.dur + 10} layout="none"><SceneScreen sc={sc} /></Sequence>
        ))}
      </Phone>
      {SCENES.map((sc) => (
        <Sequence key={"c" + sc.id} from={START[sc.id]} durationInFrames={sc.dur} layout="none"><CapSeq sc={sc} /></Sequence>
      ))}
      <Sequence from={START["link"]} durationInFrames={D("link")} layout="none"><ChipSeq at={46 * D("link") / OD.link} top={1490} text="…/ruqya-followup/?c=0550123456-K7mR" /></Sequence>
      <Sequence from={START["score"]} durationInFrames={D("score")} layout="none"><ChipSeq at={30 * D("score") / OD.score} top={1490} text="تلقائياً بلا حساب يدوي" /></Sequence>
      <Sequence from={START["shop"]} durationInFrames={D("shop")} layout="none"><ChipSeq at={20 * D("shop") / OD.shop} top={1490} text="خصم 200 دج يُحسب لك تلقائياً" /></Sequence>
      <Sequence from={START["outro"]} durationInFrames={D("outro")} layout="none"><OutroSeq /></Sequence>
      {/* الصوت: الشرح + المؤثرات */}
      {SCENES.map((sc) => (
        <Sequence key={"a" + sc.id} from={START[sc.id] + T[sc.id].lead} layout="none"><Audio src={staticFile("audio/" + sc.id + ".wav")} volume={1} /></Sequence>
      ))}
      {SCENES.map((sc) => (
        <Sequence key={"x" + sc.id} from={START[sc.id]} durationInFrames={sc.dur} layout="none"><SceneSfx id={sc.id} dur={sc.dur} /></Sequence>
      ))}
      {/* الترجمة السفلية */}
      {SCENES.map((sc) => (
        <Sequence key={"s" + sc.id} from={START[sc.id]} durationInFrames={sc.dur} layout="none"><Subs id={sc.id} /></Sequence>
      ))}
      <div style={{ position: "absolute", left: 0, bottom: 0, height: 10, width: `${prog * 100}%`, background: `linear-gradient(90deg,${GREEN},${GOLD})` }} />
    </AbsoluteFill>
  );
};
const SceneScreen: React.FC<{ sc: Sc }> = ({ sc }) => { const f = useCurrentFrame(); return <Content id={sc.id} f={f} dur={sc.dur} />; };
const CapSeq: React.FC<{ sc: Sc }> = ({ sc }) => { const f = useCurrentFrame(); return <Caption sc={sc} local={f} />; };
const ChipSeq: React.FC<{ at: number; top: number; text: string }> = ({ at, top, text }) => { const f = useCurrentFrame(); return <Chip f={f} at={at} text={text} top={top} />; };
const OutroSeq: React.FC = () => { const f = useCurrentFrame(); return <Outro f={f} />; };
