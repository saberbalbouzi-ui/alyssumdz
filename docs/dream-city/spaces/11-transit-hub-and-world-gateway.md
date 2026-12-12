# IMAGINIA — Transit Hub & World Gateway (CITY-11)

**Status:** Space specification for sequential production  
**Planning only:** This file does not mean the space is implemented or accepted.  
**Governing product vision:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master sequence:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Product purpose

وجهة أخيرة تربط المدينة بالعوالم الجديدة وتشرح التنقل وتمنع الشعور بأن العوالم قوائم منفصلة.

## 2. Competitive benchmark and required differentiation

**What the market already has:** Toca تستخدم خريطة واسعة وانتقالات بين مناطق؛ PK XD عالم مفتوح مع بوابات وفعاليات. بوابة شكلية لا تضيف قيمة.

**IMAGINIA's additional player value:** محطة قصصية آمنة تجعل السفر امتداداً للمغامرة: الطفل يجهز حقيبته، يختار وجهة مفتوحة، يحفظ سياق رحلته، ويعود إلى المدينة مع مقتنيات ونتائج من العالم الآخر.

Before implementation, refresh this benchmark against current official competitor pages/store updates. Do not claim the feature is unique merely because it is in this brief. The differentiation must be proven through the interaction and memory outcomes below.

## 3. Zones and spatial layout

1. ردهة المحطة وخريطة الرحلات.
2. منصة انتظار وتصميمات مقاعد.
3. مكتب تذاكر رمزي/بوابة وجهات.
4. ركن تجهيز حقيبة الرحلة.
5. بوابة العودة وسجل الرحلات.

## 4. Recurring cast and schedules

مرشد/ة السفر، موظف/ة المحطة، شخصيات ودودة تظهر في رحلات مختلفة. لا محادثات مفتوحة مع الغرباء.

All named characters require individual daily schedule profiles. Reuse the schedule system in `DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md`; do not create generic shared schedules or simulate every off-screen NPC continuously.

## 5. Minimum 16 real interactions

Each item is a distinct action chain, not merely a hotspot or animation. Every chain needs a target, player action, visible feedback, outcome/state change, safe reset, stable interaction ID and localization keys.

1. قراءة خريطة العالم واختيار وجهة متاحة بناءً على تقدم اللعبة.
2. فحص بطاقة الوجهة والتعرف على الطقس والأنشطة المتوقعة.
3. تجهيز حقيبة من عناصر المخزون مع حد منطقي للأغراض المحمولة.
4. اختيار رفيق رحلة من الأسرة أو شخصية معروفة.
5. مطابقة رموز الاتجاهات مع وجهة الرحلة.
6. مشاهدة تسلسل سفر قصير يوضح الانتقال دون قطع مفاجئ.
7. اختيار بطاقة نشاط تمهيدي قبل الوصول.
8. استلام تذكار محطة مرتبط برحلة مكتملة.
9. ترتيب صور الرحلة في ألبوم الرحلات.
10. فتح خريطة العودة إلى آخر موقع آمن في المدينة.
11. اختيار ما سيعرض في لوحة الرحلات بالساحة.
12. مقارنة طقس المدينة والعالم على شكل رموز تعليمية.
13. ترتيب أغراض الرحلة وإعادة ما لا يحتاجه اللاعب للمخزون.
14. إصلاح لوحة اتجاهات بصرياً بتركيب رموز كبيرة.
15. اختيار زاوية انتظار مريحة والتفاعل مع شخصية المحطة بحوار قصير معد مسبقاً.
16. مراجعة ذكريات الرحلة ورؤية عنصر واحد على الأقل تغيّر في العالم بعد العودة.

## 6. Story connections and cross-space consequences

تربط قصص العوالم المستقبلية. لا تفتح وجهة قبل توفر Golden Slice معتمد. لا تجعل قصص البيت/الحي تعتمد على السفر.

The space should support at least three stable story-hook IDs or meaningful cross-space links. Store outcomes as compact IDs/flags; do not log unlimited dialogue or per-frame activity.

## 7. Persistent world memory

العوالم المفتوحة، آخر موقع آمن، مقتنيات الرحلة، بطاقة التذكار، نتائج محددة تعود إلى المدينة إذا سمح تعريف العالم بذلك.

## 8. Art direction and production assets

محطة ذات هوية موحدة مع اختلاف بوابات العوالم، خريطة كبيرة، إشارات مصورة، مؤثرات انتقال، مناطق انتظار بسيطة. يجب أن تبقى المدينة هي محور الوصول.

Create an asset manifest with unique IDs, source/license, resolution, file format, transparent/background status, pivot/anchor, animation state, atlas grouping and reuse references. Use the established IMAGINIA Art Bible. Concept art is not a game-ready asset pack. Review assets in the actual game at phone resolution.

## 9. Child safety and accessibility

لا مواقع حقيقية ولا تتبع موقع المستخدم، لا تواصل أو سفر واقعي، لا فتح رابط خارجي، لا فتح عالم غير مكتمل.

Also provide large touch targets, readable icon-first navigation, reduced-motion/quiet options where relevant, localized Arabic/English/French UI, and no real-money requirement for core play or property progression.

## 10. Dependencies and reuse

اعتماد المدينة، أول عالم جاهز، عزل save لكل عالم، نظام المخزون، خريطة وجهات، انتقال آمن.

Reuse the common player, character, schedule, world clock, inventory, earned-only economy, interaction engine, story registry, save and audio systems. Do not create parallel implementations for this space.

## 11. Acceptance criteria

لا تُبنى قبل اختيار أول عالم. بعد البناء: 16 تفاعلاً، الوجهات المغلقة واضحة، الانتقال والحفظ/العودة لا يفسدان الحالة، لا عالم فارغ أو رابط معطل.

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
