# IMAGINIA — City Street & Town Square (CITY-01)

**Status:** Space specification for sequential production  
**Planning only:** This file does not mean the space is implemented or accepted.  
**Governing product vision:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master sequence:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Product purpose

الشارع هو النسيج الذي يربط المنزل بالفضاءات العامة والجيران، وليس مجرد ممر بين المباني.

## 2. Competitive benchmark and required differentiation

**What the market already has:** الشوارع والمتاجر والخرائط الواسعة موجودة بالفعل في Toca Boca وAvatar World وMiga. كما أن PK XD يقدم عالماً مفتوحاً للتنقل والتجمع. لذلك لا تكمن القيمة في إضافة واجهات محلات أخرى.

**IMAGINIA's additional player value:** يصبح الشارع ذاكرة اجتماعية مرئية: كل ترحيب أو غرض معاد أو عمل فني أو مناسبة يترك أثراً في الساحة ويغيّر طريقة تفاعل الجيران.

Before implementation, refresh this benchmark against current official competitor pages/store updates. Do not claim the feature is unique merely because it is in this brief. The differentiation must be proven through the interaction and memory outcomes below.

## 3. Zones and spatial layout

1. Residential lane: واجهات ومداخل منازل الجيران الثمانية أو أكثر، مع اختلاف معماري واضح.
2. Pedestrian high street: رصيف متصل، معابر آمنة وواجهات المحلات.
3. Town square: مقاعد، نافورة زخرفية آمنة، أحواض نباتات، لوحة عامة ومنصة أحداث.
4. Post & parcel counter: مكتب بريد صغير لتسليم الرسائل والطرود.
5. Community wall: جدار رسومات وإعلانات مصممة مسبقاً.

## 4. Recurring cast and schedules

منسق الساحة، موظف البريد، بائع الزهور/أصحاب المتاجر، الجيران المعروفون، أطفال زائرون. لكل شخصية جدول مستقل، وتبقى الشخصيات خارج مجال الرؤية في حالة نشاط مختصرة.

All named characters require individual daily schedule profiles. Reuse the schedule system in `DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md`; do not create generic shared schedules or simulate every off-screen NPC continuously.

## 5. Minimum 16 real interactions

Each item is a distinct action chain, not merely a hotspot or animation. Every chain needs a target, player action, visible feedback, outcome/state change, safe reset, stable interaction ID and localization keys.

1. فتح خريطة الساحة واختيار منزل أو وجهة؛ يظهر مسار بصري ويُحدّث سجل الأماكن المكتشفة.
2. عبور ممر المشاة: الاقتراب، انتظار الإشارة المناسبة، ثم العبور مع توقف حركة المركبات.
3. قراءة لوحة الإعلانات واختيار إعلان جاهز لتثبيته أو إزالته.
4. إعداد بطاقة تهنئة مصورة لجار معروف وإرسالها من صندوق البريد.
5. فرز الطرود حسب رموز المنازل ووضعها في الرف الصحيح.
6. استلام طرد الأسرة بعد مطابقة رمز المستلم؛ يظهر محتواه في المخزون.
7. إعادة غرض مفقود إلى صاحبه المعروف ومشاهدة رد فعله.
8. سقي حوض الساحة وملاحظة تغير حالة التربة والنبات.
9. فرز مخلفات نظيفة إلى حاويات إعادة التدوير مع استجابة مرئية.
10. دعوة فرد من الأسرة للجلوس على المقعد واختيار حوار قصير مُعد مسبقاً.
11. تركيب قطع لوحة فنية عامة حتى تظهر صورة الحي كاملة.
12. اختيار زينة للمنصة العامة وتركيبها لمناسبة قادمة.
13. اتباع علامات طباشير مصورة للعثور على تفصيل مخفي في الساحة.
14. مساعدة جار على نقل سلة خفيفة على الرصيف وإيصالها إلى مدخله.
15. استخدام خريطة خطوط الحافلة المصورة وتحديد وجهة؛ لا توجد مواصلات حقيقية أو بيانات شخصية.
16. تنظيم صورة جماعية اختيارية بعد مناسبة، مع حفظ إطار الصورة كذكرى داخل اللعبة.

## 6. Story connections and cross-space consequences

N01 الترحيب بالجيران، N02 السلة المشتركة، N05 تبادل الكتب، N08 تدريب موسيقي، N09 جدار الصور، N12 يوم الأشرطة، G12 إعادة مرش الماء. لا تُفعّل حكاية قبل توفر الشخصيات والمواقع المطلوبة.

The space should support at least three stable story-hook IDs or meaningful cross-space links. Store outcomes as compact IDs/flags; do not log unlimited dialogue or per-frame activity.

## 7. Persistent world memory

رسائل أرسلت/استلمت، أغراض أعيدت، رسومات معلقة، ديكور المناسبة، أحداث مكتملة، درجات الألفة مع كل جار. لا تخزن سجل محادثات نصياً غير محدود.

## 8. Art direction and production assets

منظور جانبي متصل، واجهات منازل مختلفة، أرصفة مرسومة بخامات، لافتات أيقونية قابلة للتوطين، طبقات أمامية/وسطى/خلفية، نباتات متحركة وحركة بيئية خفيفة. علامة بصرية مركزية للساحة.

Create an asset manifest with unique IDs, source/license, resolution, file format, transparent/background status, pivot/anchor, animation state, atlas grouping and reuse references. Use the established IMAGINIA Art Bible. Concept art is not a game-ready asset pack. Review assets in the actual game at phone resolution.

## 9. Child safety and accessibility

المشاة أولاً؛ لا تشجيع على اللعب في الطريق؛ لا تواصل مفتوح مع غرباء؛ لا دخول منزل إلا عبر اختيار زيارة واضح لشخصية معروفة؛ لا عناوين أو خرائط حقيقية.

Also provide large touch targets, readable icon-first navigation, reduced-motion/quiet options where relevant, localized Arabic/English/French UI, and no real-money requirement for core play or property progression.

## 10. Dependencies and reuse

المنزل والحي، سجل الجيران، الزيارات، نظام الشخصية، المخزون، الساعة والإضاءة، الحفظ والقصص.

Reuse the common player, character, schedule, world clock, inventory, earned-only economy, interaction engine, story registry, save and audio systems. Do not create parallel implementations for this space.

## 11. Acceptance criteria

16 تفاعلاً فريداً على الأقل، ملاحة لمس مستقرة، تسليم بريد وطرود، أحداث تغيّر الساحة، حفظ وإعادة تحميل، وعدم وجود ممرات مسدودة أو سلوك طريق غير آمن.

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
