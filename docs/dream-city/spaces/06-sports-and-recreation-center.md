# IMAGINIA — Sports & Recreation Center (CITY-06)

**Status:** Space specification for sequential production  
**Planning only:** This file does not mean the space is implemented or accepted.  
**Governing product vision:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master sequence:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Product purpose

مركز حركة وترفيه يجمع أنشطة فردية وتعاونية بسيطة، ويتيح لكل شخصية نشاطاً يحبه دون فرض منافسة.

## 2. Competitive benchmark and required differentiation

**What the market already has:** الألعاب المصغرة والرياضة والتحديات شائعة، وPK XD يقدم ألعاباً جماعية وأحداثاً. لا ننافس بعدد mini-games فقط.

**IMAGINIA's additional player value:** الأنشطة مرتبطة بشخصيات لها اهتمامات وروتين؛ ما يتعلمه الطفل أو يصنعه في الاستوديو يمكن عرضه هنا، وتظل النتائج غير عقابية.

Before implementation, refresh this benchmark against current official competitor pages/store updates. Do not claim the feature is unique merely because it is in this brief. The differentiation must be proven through the interaction and memory outcomes below.

## 3. Zones and spatial layout

1. قاعة حركة ورقص.
2. مساحة توازن وجمباز منخفضة.
3. ساحة كرة وألعاب جماعية.
4. منطقة إيقاع وموسيقى أصلية.
5. ركن هدوء وتمدد.

## 4. Recurring cast and schedules

مدرب/ة مرح، منسق أنشطة، أطفال وجيران ذوو مستويات مختلفة. لا تُصنف الشخصيات بحسب الجنس أو الجسد.

All named characters require individual daily schedule profiles. Reuse the schedule system in `DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md`; do not create generic shared schedules or simulate every off-screen NPC continuously.

## 5. Minimum 16 real interactions

Each item is a distinct action chain, not merely a hotspot or animation. Every chain needs a target, player action, visible feedback, outcome/state change, safe reset, stable interaction ID and localization keys.

1. اختيار نشاط من لوحة مصورة مع شرح حركة سريع.
2. اتباع تسلسل رقص قصير من حركات واضحة.
3. مطابقة إيقاع بالتصفيق مع صوت أصلي.
4. قفز حبل بإيقاع قابل لتعديل الصعوبة دون عقوبة.
5. المشي على مسار توازن منخفض مع خيار تخطي.
6. رمي كرة في سلة من مسافة مناسبة مع مساعدة تصويب.
7. تمرير كرة بين شخصيتين بالتناوب.
8. إسقاط أقماع خفيفة بكرة إسفنجية.
9. تجربة مسار حركة يتضمن قفزاً فوق وسائد منخفضة.
10. لعبة ذاكرة حركية لمطابقة وضعيات بسيطة.
11. اختيار شريك لأداء حركة متزامنة.
12. تنظيم سباق مرح قصير مع شخصيات AI محددة الحركة دون لاعب آخر حقيقي.
13. بناء مسار عوائق من قطع آمنة كبيرة ثم تجربته.
14. تسجيل إنجاز شخصي غير تنافسي في لوحة ملصقات.
15. اختيار استراحة وتمدد وتنفس بصري بسيط.
16. مساعدة مدرب على إعادة الأدوات إلى رفوفها وترتيب القاعة.

## 6. Story connections and cross-space consequences

مغامرات لاحقة خاصة بالبطولات المرحة والأنشطة الجماعية؛ ترتبط N08 بالتدريب الموسيقي، N12 بالعرض في الحي، وتظهر نتائج الأنشطة في لوحة الإنجاز الشخصية.

The space should support at least three stable story-hook IDs or meaningful cross-space links. Store outcomes as compact IDs/flags; do not log unlimited dialogue or per-frame activity.

## 7. Persistent world memory

حركات مفضلة، ملصقات مشاركة، إعداد مسار صنعه الطفل، زينة نشاط جماعي. لا ترتيب عالمي ولا عقوبة لفشل الحركة.

## 8. Art direction and production assets

قاعة متعددة المناطق، أدوات رياضية آمنة واضحة الحجم، مساحات فارغة للحركة، خامات أرضية مناسبة، كاميرا لا تقطع الشخصية.

Create an asset manifest with unique IDs, source/license, resolution, file format, transparent/background status, pivot/anchor, animation state, atlas grouping and reuse references. Use the established IMAGINIA Art Bible. Concept art is not a game-ready asset pack. Review assets in the actual game at phone resolution.

## 9. Child safety and accessibility

لا حركات خطرة أو قفزات عالية، لا خطاب وزن/شكل جسم أو مقارنة جسدية، لا ضغط زمني، إعدادات حساسية/سرعة، بدائل أقل حركة.

Also provide large touch targets, readable icon-first navigation, reduced-motion/quiet options where relevant, localized Arabic/English/French UI, and no real-money requirement for core play or property progression.

## 10. Dependencies and reuse

نظام تحريك rig، لمس وتحكم، مؤثرات صوتية، شخصيات جانبية وجداول.

Reuse the common player, character, schedule, world clock, inventory, earned-only economy, interaction engine, story registry, save and audio systems. Do not create parallel implementations for this space.

## 11. Acceptance criteria

16 نشاطاً مختلفاً، اختيار مستوى الراحة، تسجيل نتائج غير تنافسية، عدم وجود تصادمات أو تحكم معطل، أداء هاتف مستقر.

Completion evidence must include:
- a visual sheet of all zones and the modular asset inventory;
- a table mapping all 16+ interactions to IDs, action steps, outcomes and tests;
- a gameplay recording showing multiple interactions and at least one persistent outcome;
- screenshots at representative phone and desktop viewports;
- tests for save/reload, touch behavior and safe reset;
- performance/memory measurements on a representative mid-range phone;
- exact unresolved issues and a truthful status update.

## 12. Claude's sequential execution instruction

Implement this destination only when the master roadmap says it is next and its dependencies are accepted. Audit the existing baseline before replacement. Preserve all unrelated working-tree changes. Finish the art, interactions, schedules, outcomes, tests and visual review before moving to the next destination. Do not start another destination in parallel except independent art tasks after the contracts are frozen. Do not push to GitHub or deploy to production without explicit authorization.

---

## 13. Competitor sources to re-check

- Toca Boca official product page: https://www.tocaboca.com/toca-boca-world
- Toca Boca World Google Play listing: https://play.google.com/store/apps/details?id=com.tocaboca.tocalifeworld
- Avatar World Google Play listing: https://play.google.com/store/apps/details?id=com.pazugames.avatarworld
- Miga World Google Play listing: https://play.google.com/store/apps/details?id=com.miga.world
- PK XD official site: https://en.playpkxd.com/
- PK XD Google Play listing: https://play.google.com/store/apps/details?id=com.movile.playkids.pkxd

**Review date for the current master comparison:** 12 December 2026. Re-check official pages and store changelogs before making a new implementation proposal; do not assume this snapshot stays current.
