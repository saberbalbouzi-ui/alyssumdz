# IMAGINIA — City Park & Nature Discovery (CITY-02)

**Status:** Space specification for sequential production  
**Planning only:** This file does not mean the space is implemented or accepted.  
**Governing product vision:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master sequence:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Product purpose

حديقة عامة مختلفة عن حديقة المنزل: مساحة مشتركة للطبيعة واللعب والمراقبة والاكتشاف.

## 2. Competitive benchmark and required differentiation

**What the market already has:** الحدائق والشواطئ والحيوانات ومناطق اللعب شائعة في مكتبات Toca وAvatar وMiga. مجرد إضافة أرجوحة أو فراشات لا تكفي.

**IMAGINIA's additional player value:** حديقة تتغير بسبب أعمال الطفل: أحواض تنمو، دفتر طبيعة يتوسع، مسارات اكتشاف، ومواطن صغيرة تتحسن مع الأنشطة.

Before implementation, refresh this benchmark against current official competitor pages/store updates. Do not claim the feature is unique merely because it is in this brief. The differentiation must be proven through the interaction and memory outcomes below.

## 3. Zones and spatial layout

1. مدخل وخريطة الحديقة.
2. منطقة ألعاب أطفال مع مساحات واضحة.
3. مسار طبيعة ومواقع مراقبة.
4. مرج زهور وأحواض عامة.
5. مسطح نزهة ومنطقة هدوء.

## 4. Recurring cast and schedules

مسؤول الحديقة، عائلات زائرة، أطفال، زوار من الجيران، فراشات وطيور ككائنات بيئية. جداول الشخصيات خفيفة.

All named characters require individual daily schedule profiles. Reuse the schedule system in `DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md`; do not create generic shared schedules or simulate every off-screen NPC continuously.

## 5. Minimum 16 real interactions

Each item is a distinct action chain, not merely a hotspot or animation. Every chain needs a target, player action, visible feedback, outcome/state change, safe reset, stable interaction ID and localization keys.

1. اختيار مسار من خريطة الحديقة واتباع علامات الاتجاه.
2. استخدام الأرجوحة بحركة محدودة وسلسة مع توقف آمن.
3. استخدام الزحليقة مع حركة نزول وهبوط واضحة.
4. تشكيل رسمة في الرمل بأدوات كبيرة آمنة ثم حفظها مؤقتاً.
5. تمرير الكرة مع فرد من الأسرة أو جار وفق أدوار بسيطة.
6. مراقبة فراشات من مسافة وتسجيل ألوانها في دفتر الطبيعة دون الإمساك بها.
7. استخدام نقطة مراقبة الطيور ومطابقة الطيور المرئية مع بطاقات مصورة.
8. جمع أوراق ساقطة وفرزها حسب الشكل دون إتلاف النباتات.
9. زراعة زهرة في حوض عام بعد اختيار نوعها ومكانها.
10. سقي الأحواض التي تظهر علامة احتياج للماء فقط.
11. تجهيز حصيرة نزهة وترتيب سلة طعام جاهزة.
12. إعادة ملء قارورة ماء قابلة لإعادة الاستخدام من نافورة شرب.
13. مطابقة ظل الساعة الشمسية مع فترة اليوم العامة.
14. فرز النفايات النظيفة إلى صناديق إعادة التدوير.
15. اتباع أدلة مصورة لاكتشاف علامة طبيعية مخفية.
16. المشاركة في نشاط جماعي لطيف مثل مسار توازن منخفض أو أطواق أرضية.

## 6. Story connections and cross-space consequences

G01 النبتة الأولى، G02 ركن الفراشات، G03 مغذي الطيور، G04 مسار المرش، G05 حصاد الأسرة، G06 طريق الفوانيس، G07 زائر صغير، G08 الكرة الحمراء، G09 النزهة، G10 صورة الظلال، G11 معرض الحديقة، G12 مرش الجار.

The space should support at least three stable story-hook IDs or meaningful cross-space links. Store outcomes as compact IDs/flags; do not log unlimited dialogue or per-frame activity.

## 7. Persistent world memory

دفتر الطبيعة، أحواض تنمو، زينة موسمية، مسار نظيف، رسومات معروضة، ظهور زوار بيئيين بعد أنشطة محددة.

## 8. Art direction and production assets

حديقة متعددة المناطق مع أشجار ذات تيجان وطبقات عمق، خامات أرضية متنوعة، حوض زهور، ألعاب واضحة، نقاط مراقبة، تفاصيل متحركة للريح والغيوم. لا ازدحام بصري.

Create an asset manifest with unique IDs, source/license, resolution, file format, transparent/background status, pivot/anchor, animation state, atlas grouping and reuse references. Use the established IMAGINIA Art Bible. Concept art is not a game-ready asset pack. Review assets in the actual game at phone resolution.

## 9. Child safety and accessibility

لا دخول لمياه عميقة، لا إطعام أو إمساك الحيوانات البرية، لا تسلق أشجار عالية، معدات اللعب لها حركة آمنة، والحشرات تُراقب ولا تؤذى.

Also provide large touch targets, readable icon-first navigation, reduced-motion/quiet options where relevant, localized Arabic/English/French UI, and no real-money requirement for core play or property progression.

## 10. Dependencies and reuse

محرك الحركة واللمس، نظام الوقت والإضاءة، أصول النباتات والحيوانات، عناصر الحديقة، دفتر مقتنيات.

Reuse the common player, character, schedule, world clock, inventory, earned-only economy, interaction engine, story registry, save and audio systems. Do not create parallel implementations for this space.

## 11. Acceptance criteria

16 تفاعلاً، اختلاف واضح عن حديقة المنزل، نتائج بيئية محفوظة، حركات لعب آمنة، أداء هاتف ثابت.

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
