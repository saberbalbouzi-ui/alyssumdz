# IMAGINIA — Beauty & Style Studio (CITY-05)

**Status:** Space specification for sequential production  
**Planning only:** This file does not mean the space is implemented or accepted.  
**Governing product vision:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master sequence:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Product purpose

تطوير الصالون الحالي إلى استوديو للعناية بالمظهر والتعبير الإبداعي، مع فصل تصفيف الشعر عن التجارب التجميلية غير المناسبة للعمر.

## 2. Competitive benchmark and required differentiation

**What the market already has:** صالونات الشعر والأزياء موجودة في Toca وAvatar وMiga. مجرد أزرار قص/لون لا تميزنا.

**IMAGINIA's additional player value:** كل إجراء يظهر على الشخصية أثناء التنفيذ، ويتوافق مع النظام الهجين للشخصية، وتظل النتيجة صالحة عبر جميع الحركات والمنظورات.

Before implementation, refresh this benchmark against current official competitor pages/store updates. Do not claim the feature is unique merely because it is in this brief. The differentiation must be proven through the interaction and memory outcomes below.

## 3. Zones and spatial layout

1. استقبال واختيار موعد رمزي بلا انتظار.
2. محطة غسل وتجفيف الشعر.
3. محطة قص وتصفيف.
4. مرآة وتجربة إكسسوارات.
5. ركن أظافر/رسم مؤقت آمن اختياري.

## 4. Recurring cast and schedules

مصفف/ة رئيسي/ة ومساعد/ة وزوار من العائلة والجيران، لكل منهم ذوق اختياري دون تنميط.

All named characters require individual daily schedule profiles. Reuse the schedule system in `DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md`; do not create generic shared schedules or simulate every off-screen NPC continuously.

## 5. Minimum 16 real interactions

Each item is a distinct action chain, not merely a hotspot or animation. Every chain needs a target, player action, visible feedback, outcome/state change, safe reset, stable interaction ID and localization keys.

1. اختيار خدمة من بطاقات مصورة.
2. اختيار تسريحة من مكتبة مع عرض أمامي/جانبي.
3. غسل الشعر بخطوات مائية مرئية وفق رغبة الطفل.
4. تجفيف الشعر بحركة موجهة ومؤثرات هواء خفيفة.
5. تمشيط الشعر وتقسيمه إلى خصل قابلة للتشكيل.
6. قص أطراف افتراضي مع معاينة قبل وبعد وخيار تراجع.
7. تغيير لون الشعر بفرشاة مقسمة لا بملء مسطح فقط.
8. إضافة خصل لونية متوافقة مع التسريحة.
9. تجربة ضفيرة أو كعكة أو ذيل حصان مع حركة مناسبة.
10. اختيار غطاء رأس أو حجاب متوافق مع بنية الشعر والrig.
11. تركيب مشبك أو ربطة أو طوق ورؤية ثباته أثناء الحركة.
12. اختيار قبعة أو نظارات وتجربتها مع الشعر.
13. اختيار إكسسوارات أذن آمنة وغير إجبارية.
14. تجربة طقم ملابس منسق مع التسريحة.
15. تصوير إطلالة أمام مرآة داخل اللعبة وحفظها كخيار مظهر.
16. تنظيف المحطة وإعادة الأدوات إلى أماكنها مع استجابة من العامل.

## 6. Story connections and cross-space consequences

تدعم N07 الاستعداد لمناسبة الجيران، N12 أزياء الاحتفال، ويمكن أن يظهر أثر التصفيف في صور العائلة. لا تجعل أي مظهر شرطاً لقبول شخصية.

The space should support at least three stable story-hook IDs or meaningful cross-space links. Store outcomes as compact IDs/flags; do not log unlimited dialogue or per-frame activity.

## 7. Persistent world memory

تسريحات مفضلة، إطلالات محفوظة، لون شعر مختار، مظهر مرتبط بالشخصية. لا تحفظ صوراً حقيقية أو بيانات وجه خارج اللعبة.

## 8. Art direction and production assets

إضاءة مرآة، خزائن أدوات، خامات شعر واضحة، مرايا لا تكسر المنظور، أدوات مفصولة وأصول شفافة. يجب أن تتطابق التفاصيل مع Art Bible.

Create an asset manifest with unique IDs, source/license, resolution, file format, transparent/background status, pivot/anchor, animation state, atlas grouping and reuse references. Use the established IMAGINIA Art Bible. Concept art is not a game-ready asset pack. Review assets in the actual game at phone resolution.

## 9. Child safety and accessibility

لا جراحة أو حقن أو إجراءات طبية، لا مواد كيميائية حقيقية، لا أحكام على المظهر أو الجسد، لا مكافأة لاتباع معيار جمال معين.

Also provide large touch targets, readable icon-first navigation, reduced-motion/quiet options where relevant, localized Arabic/English/French UI, and no real-money requirement for core play or property progression.

## 10. Dependencies and reuse

الشخصيات الهجينة، أصول الشعر والملابس، نظام rig والتحريك، حفظ المظهر.

Reuse the common player, character, schedule, world clock, inventory, earned-only economy, interaction engine, story registry, save and audio systems. Do not create parallel implementations for this space.

## 11. Acceptance criteria

16 تفاعلاً، تغيرات مرئية أثناء الخطوات، hair/outfit layering لا يتعارض مع الحركة، تراجع وإعادة ضبط، اختبارات شخصية/حجاب/سماعة.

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
