# IMAGINIA — Community Culture & Event Hall (CITY-10)

**Status:** Space specification for sequential production  
**Planning only:** This file does not mean the space is implemented or accepted.  
**Governing product vision:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master sequence:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Product purpose

مركز يجمع أعمال الأطفال والجيران، العروض والاحتفالات والنوادي، ويحوّل إبداع الطفل إلى أحداث يراها العالم.

## 2. Competitive benchmark and required differentiation

**What the market already has:** المهرجانات والفعاليات الموسمية موجودة في Toca وAvatar وPK XD. عرض حفلة فقط ليس تميزاً.

**IMAGINIA's additional player value:** المناسبات تُبنى من أعمال اللاعبين داخل عالمهم: ملصق صنعه في Maker Studio، زينة اختارها في السوق، نباتات من الحديقة وشخصيات يعرفها؛ وبعد الحدث تبقى الذكرى والتغيير.

Before implementation, refresh this benchmark against current official competitor pages/store updates. Do not claim the feature is unique merely because it is in this brief. The differentiation must be proven through the interaction and memory outcomes below.

## 3. Zones and spatial layout

1. قاعة عرض ومعرض.
2. منصة عروض صغيرة.
3. غرفة تحضير وزينة.
4. مساحة نوادٍ وأنشطة.
5. ساحة خارجية مرتبطة بالقاعة.

## 4. Recurring cast and schedules

منظم فعاليات، فنان/ة، موسيقي/ة، شخصيات الجيران والأسرة، زوار. لكل شخصية أوقات مشاركة محددة دون حشد متزامن ثقيل.

All named characters require individual daily schedule profiles. Reuse the schedule system in `DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md`; do not create generic shared schedules or simulate every off-screen NPC continuously.

## 5. Minimum 16 real interactions

Each item is a distinct action chain, not merely a hotspot or animation. Every chain needs a target, player action, visible feedback, outcome/state change, safe reset, stable interaction ID and localization keys.

1. اختيار نوع فعالية من لوحة صور: معرض، عرض، يوم عائلة، حفل موسمي.
2. تحديد ترتيب برنامج الفعالية باستخدام بطاقات قابلة للسحب.
3. اختيار ملصق أو عمل من Maker Studio لعرضه.
4. تجهيز بطاقات دعوة وإرسالها إلى عائلات معروفة.
5. ترتيب المقاعد ومسارات الحركة للزوار.
6. اختيار ألوان وإضاءة المنصة.
7. تركيب خلفية عرض من وحدات فنية معيارية.
8. تنظيم عرض إيقاعي قصير بحركات أصلية.
9. إعداد ركن رسم أو حرفة للزوار.
10. اختيار طاولة ضيافة بأطعمة تمثيلية من السوق.
11. استقبال الزوار وتوجيههم إلى أركان الحدث.
12. تشغيل عرض صور يضم رسومات اللاعب وذكريات القصص المكتملة.
13. اختيار وضعية صورة جماعية وحفظ بطاقة تذكارية.
14. تنظيم نشاط تعاوني بسيط للجمهور دون ترتيب عالمي.
15. جمع الزينة بعد انتهاء المناسبة وفرز ما سيعاد استخدامه.
16. اختيار ما يبقى معروضاً في القاعة بعد الحدث ومشاهدة التغيير الدائم.

## 6. Story connections and cross-space consequences

تربط N07 عيد ميلاد الجار، N08 العرض الموسيقي، N09 معرض الجدار، N12 يوم الأشرطة، H05 صورة العائلة وG11 معرض الحديقة.

The space should support at least three stable story-hook IDs or meaningful cross-space links. Store outcomes as compact IDs/flags; do not log unlimited dialogue or per-frame activity.

## 7. Persistent world memory

نوع الحدث، الأعمال المعروضة، زينة القاعة، صورة ذكرى، شخصيات شاركت، عناصر يعاد استخدامها. تجنب سجل مشاركات غير محدود.

## 8. Art direction and production assets

قاعة ذات عمق وإضاءة مسرحية دافئة، معرض مرن، أنظمة تعليق أعمال، كواليس، منصة صغيرة وجمهور محدود محسوب للأداء.

Create an asset manifest with unique IDs, source/license, resolution, file format, transparent/background status, pivot/anchor, animation state, atlas grouping and reuse references. Use the established IMAGINIA Art Bible. Concept art is not a game-ready asset pack. Review assets in the actual game at phone resolution.

## 9. Child safety and accessibility

فعاليات محلية داخل اللعبة فقط، لا بث مباشر أو دعوات خارجية أو محادثات، لا عداد حضور/ضغط، محتوى العرض من مكتبة أصول آمنة أو أعمال اللاعب المحلية.

Also provide large touch targets, readable icon-first navigation, reduced-motion/quiet options where relevant, localized Arabic/English/French UI, and no real-money requirement for core play or property progression.

## 10. Dependencies and reuse

Maker Studio، Street، Neighbor system، story memory، inventory، lighting/audio.

Reuse the common player, character, schedule, world clock, inventory, earned-only economy, interaction engine, story registry, save and audio systems. Do not create parallel implementations for this space.

## 11. Acceptance criteria

16 تفاعلاً، فعالية من الإعداد إلى النتيجة، أعمال الطفل تظهر فعلاً، نتائج تحفظ وتؤثر في القاعة/الساحة، أداء مستقر مع عدد شخصيات مضبوط.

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
