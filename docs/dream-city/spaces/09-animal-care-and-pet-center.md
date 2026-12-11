# IMAGINIA — Animal Care & Pet Center (CITY-09)

**Status:** Space specification for sequential production  
**Planning only:** This file does not mean the space is implemented or accepted.  
**Governing product vision:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master sequence:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Product purpose

فضاء للحيوانات والرفق بها، يربط المراقبة والتعلم والزيارات والحيوانات المنزلية دون تحويلها إلى نظام احتياجات عقابي.

## 2. Competitive benchmark and required differentiation

**What the market already has:** Toca تذكر dog daycare؛ Avatar توسع بالبيطري؛ Miga لديها حيوانات ومتاجر حيوانات؛ PK XD لديه تبني وتطور حيوانات. لذلك مجرد عيادة أو متجر تبنٍّ مكرر.

**IMAGINIA's additional player value:** الحيوان كائن له شخصية وعلاقة وذاكرة: إذا ساعد الطفل حيواناً أو تعلّم سلوكه، يتغير سجل الرعاية وقد يصبح ضيفاً مألوفاً أو حيواناً منزلياً وفق قصة آمنة.

Before implementation, refresh this benchmark against current official competitor pages/store updates. Do not claim the feature is unique merely because it is in this brief. The differentiation must be proven through the interaction and memory outcomes below.

## 3. Zones and spatial layout

1. منطقة استقبال وتعريف بالحيوانات.
2. مناطق مراقبة أنواع مختلفة.
3. مساحة لعب آمنة للحيوانات الأليفة.
4. ركن رعاية وتنظيف بسيط.
5. حديقة خارجية للمراقبة والتفاعل.

## 4. Recurring cast and schedules

مسؤول رعاية حيوانات، مساعد، صاحب حيوان زائر، حيوانات منزلية وزوار أنواع مختلفة. كل نوع يملك rig وسلوكاً خاصاً.

All named characters require individual daily schedule profiles. Reuse the schedule system in `DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md`; do not create generic shared schedules or simulate every off-screen NPC continuously.

## 5. Minimum 16 real interactions

Each item is a distinct action chain, not merely a hotspot or animation. Every chain needs a target, player action, visible feedback, outcome/state change, safe reset, stable interaction ID and localization keys.

1. التعرف على الحيوان بمطابقة صورة واسم وموطن.
2. اختيار نشاط ملاحظة دون لمس للحيوان الخجول.
3. تجهيز وعاء ماء مناسب بمساعدة المسؤول.
4. اختيار لعبة آمنة مناسبة لنوع الحيوان.
5. لعب تمرير كرة مع كلب تحت إشراف الشخصية المختصة.
6. استخدام فرشاة لطيفة على حيوان معتاد على التمشيط.
7. تنظيف مكان استراحة الحيوان وترتيب الفراش.
8. مطابقة الطعام التمثيلي مع نوع الحيوان وفق بطاقة إرشاد داخل اللعبة.
9. إعداد بطاقة تعريف لحيوان زائر تتضمن اسماً ورمزاً وسمات مرئية.
10. إكمال مسار إثراء بيئي: نفق/صندوق/منصة منخفضة مناسبة للنوع.
11. مراقبة طائر أو أرنب من خلف حاجز مناسب دون إخافته.
12. اختيار زينة لبيت الحيوان دون تغيير احتياجاته الأساسية.
13. المساعدة في إعادة حيوان معروف إلى صاحبه عبر بطاقة تعريف وموافقة المسؤول.
14. اختيار حيوان جاهز للتبني ضمن قواعد اللعبة وإضافته للأسرة إن كانت السعة تسمح.
15. مقارنة آثار أقدام مصورة وتحديد الحيوان في دفتر الاكتشاف.
16. تجهيز حقيبة زيارة تحتوي أدوات رعاية آمنة ومرافقة المسؤول إلى الحديقة.

## 6. Story connections and cross-space consequences

تدعم G02/G03/G07 وH12، وحكايات مستقبلية للحيوان المفقود/العودة لصاحبه. لا تغيّر حبكات القصص الحالية.

The space should support at least three stable story-hook IDs or meaningful cross-space links. Store outcomes as compact IDs/flags; do not log unlimited dialogue or per-frame activity.

## 7. Persistent world memory

سجل الحيوانات المعروفة، علاقة الحيوان، بطاقة الاكتشاف، إعدادات مكانه وملحقاته. لا توجد مؤشرات جوع/عطش عقابية ولا timers ضيق.

## 8. Art direction and production assets

شخصيات حيوانية أصلية ذات نسب وحركات خاصة بكل نوع، مناطق قابلة للتنظيف، خامات فرو/ريش مبسطة عالية الجودة، بيئات ليست أقفاصاً مزدحمة.

Create an asset manifest with unique IDs, source/license, resolution, file format, transparent/background status, pivot/anchor, animation state, atlas grouping and reuse references. Use the established IMAGINIA Art Bible. Concept art is not a game-ready asset pack. Review assets in the actual game at phone resolution.

## 9. Child safety and accessibility

لا مشاهد إصابة أو جراحة أو دم، لا إعطاء دواء، لا لمس حيوان غير مستعد، لا تصوير الرعاية كمسؤولية الطفل وحده، وتبقى الحالات الطبية خارج اللعب التمثيلي.

Also provide large touch targets, readable icon-first navigation, reduced-motion/quiet options where relevant, localized Arabic/English/French UI, and no real-money requirement for core play or property progression.

## 10. Dependencies and reuse

Pet rigs، أمان التفاعل، مخزون، زيارات، جداول الشخصيات، سجل علاقة/حفظ.

Reuse the common player, character, schedule, world clock, inventory, earned-only economy, interaction engine, story registry, save and audio systems. Do not create parallel implementations for this space.

## 11. Acceptance criteria

16 تفاعلاً، نوعان حيوانيان على الأقل بجودة عالية أولاً، رعاية آمنة، شخصية الحيوان تستجيب، نتائج العلاقة تحفظ ولا توجد عقوبات احتياج.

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
