# IMAGINIA — Library & Story House (CITY-08)

**Status:** Space specification for sequential production  
**Planning only:** This file does not mean the space is implemented or accepted.  
**Governing product vision:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master sequence:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Product purpose

وجهة للقراءة والخيال واكتشاف القصص وحفظ ذكريات اللعب؛ ليست نسخة من منتج IMAGINIA Books المدفوع.

## 2. Competitive benchmark and required differentiation

**What the market already has:** المنافسون يتيحون تمثيل دور المعلم/الكاتب وتأليف القصص عبر اللعب. مكتبة فقط ليست ميزة تنافسية.

**IMAGINIA's additional player value:** المكتبة تحفظ الحكايات التي عاشها الطفل داخل Worlds وتعرض آثار اختياراته، وتتيح إعادة تمثيل المغامرات بأغراض وشخصيات العالم، دون أن تتحول إلى مولّد كتب مدفوع.

Before implementation, refresh this benchmark against current official competitor pages/store updates. Do not claim the feature is unique merely because it is in this brief. The differentiation must be proven through the interaction and memory outcomes below.

## 3. Zones and spatial layout

1. رفوف كتب مصورة حسب الموضوع.
2. ركن حكاية جماعي.
3. طاولة ألغاز واكتشاف.
4. أرشيف ذكريات ومقتنيات.
5. منصة تمثيل مشاهد صغيرة.

## 4. Recurring cast and schedules

أمين/ة مكتبة، راوٍ/ة، أطفال زائرون، أفراد الأسرة. الشخصيات تقرأ وتختار مواداً وفق جداولها.

All named characters require individual daily schedule profiles. Reuse the schedule system in `DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md`; do not create generic shared schedules or simulate every off-screen NPC continuously.

## 5. Minimum 16 real interactions

Each item is a distinct action chain, not merely a hotspot or animation. Every chain needs a target, player action, visible feedback, outcome/state change, safe reset, stable interaction ID and localization keys.

1. اختيار كتاب مصور من رف موضوعي وفتح صفحاته داخل اللعبة.
2. مطابقة غلاف الكتاب مع رموز موضوعه.
3. ترتيب ثلاث صور لتكوين تسلسل حدث.
4. الاستماع إلى قراءة مسجلة/مكتوبة مسبقاً أو متابعة النص المصور دون صوت.
5. اختيار ركن قراءة مريح وتغيير وسادة/إضاءة الركن.
6. إرجاع كتاب إلى الرف حسب الرمز.
7. إعداد بطاقة استعارة رمزية لكتاب اللعبة.
8. اكتشاف كلمة أو رمز مخفي داخل صفحة مصورة.
9. حل لغز صور مستوحى من قصة قرأها الطفل.
10. اختيار شخصيتين وأغراض لتمثيل مشهد داخل منصة صغيرة.
11. تغيير خلفية مسرح القراءة وإضاءة المشهد.
12. إضافة ذكرى من مغامرة مكتملة إلى ألبوم العالم.
13. عرض غرض حصل عليه الطفل مع بطاقة تشرح من أي مغامرة جاء.
14. مقارنة نسختين من مشهد: قبل مغامرة وبعد نتيجتها.
15. إنشاء نهاية مصورة بسيطة من قوالب آمنة معدة مسبقاً دون نص حر عام.
16. دعوة فرد من الأسرة أو جار لقراءة مقطع مصور وحفظ لحظة مشتركة.

## 6. Story connections and cross-space consequences

تحتضن أرشيف نتائج H/G/N؛ يمكن أن تقدم حكايات مكتبة مستقبلية، ولا تكرر حكايات البيت والحديقة الـ36 ولا تجعل شراء Books شرطاً لفتحها.

The space should support at least three stable story-hook IDs or meaningful cross-space links. Store outcomes as compact IDs/flags; do not log unlimited dialogue or per-frame activity.

## 7. Persistent world memory

سجل الكتب المقروءة، صفحات الألبوم، ذكريات القصص المكتملة، مشاهد تمثيل محفوظة كمعرفات أصول.

## 8. Art direction and production assets

مكان دافئ، رفوف متدرجة، زوايا قراءة، كتب بأغلفة أصلية، منصة تمثيل صغيرة. التصفح سهل بصرياً ويعمل باللمس.

Create an asset manifest with unique IDs, source/license, resolution, file format, transparent/background status, pivot/anchor, animation state, atlas grouping and reuse references. Use the established IMAGINIA Art Bible. Concept art is not a game-ready asset pack. Review assets in the actual game at phone resolution.

## 9. Child safety and accessibility

لا روابط خارجية ولا تصفح إنترنت، نصوص معدة ومراجعة، لا كتابة حرة منشورة ولا تواصل مفتوح؛ فصل واضح بين المكتبة المجانية وBooks المدفوع.

Also provide large touch targets, readable icon-first navigation, reduced-motion/quiet options where relevant, localized Arabic/English/French UI, and no real-money requirement for core play or property progression.

## 10. Dependencies and reuse

Story registry، سجل outcomes، ألبوم، نظام localization، شخصية الأسرة والجيران.

Reuse the common player, character, schedule, world clock, inventory, earned-only economy, interaction engine, story registry, save and audio systems. Do not create parallel implementations for this space.

## 11. Acceptance criteria

16 تفاعلاً، الأرشيف يعرض نتائج لعب فعلية لا بيانات وهمية، إمكانية إعادة تمثيل مشاهد، عدم الخلط مع Books، دعم ثلاث لغات.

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
