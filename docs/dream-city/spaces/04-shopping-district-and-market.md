# IMAGINIA — Shopping District & Market (CITY-04)

**Status:** Space specification for sequential production  
**Planning only:** This file does not mean the space is implemented or accepted.  
**Governing product vision:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master sequence:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Product purpose

منطقة تسوق موحدة تضم السوق اليومي والأزياء والألعاب والديكور ومخبزاً/مقهى صغيراً كمساحات داخلية فرعية.

## 2. Competitive benchmark and required differentiation

**What the market already has:** التسوق والمطاعم والمخابز ومحلات الملابس والألعاب من أكثر الفضاءات تكراراً لدى المنافسين. كما تعتمد بعض الألعاب على حزم مشتريات مدفوعة.

**IMAGINIA's additional player value:** كل ما يختاره الطفل قابل للتجربة والاستخدام في البيت أو الشخصية، مع اقتصاد لعب واضح ومكتسب فقط لفتح ترقيات العقار؛ لا شراء حقيقي ولا ضغط إنفاق.

Before implementation, refresh this benchmark against current official competitor pages/store updates. Do not claim the feature is unique merely because it is in this brief. The differentiation must be proven through the interaction and memory outcomes below.

## 3. Zones and spatial layout

1. السوق الغذائي الكامل: خضار وفاكهة ومعلبات ومخبوزات مع قائمة تسوق مصورة.
2. متجر الأزياء والإكسسوارات: عرض وتجربة وتنسيق وشراء/اكتساب بعملة اللعب.
3. صالة الأثاث والديكور: معاينة الأثاث والخامات والجدران والأرضيات في منزل اللاعب.
4. منطقة واجهات تجارية مفتوحة تتصل بثلاثة مبانٍ مستقلة، لكل منها مدخل ومشهد وشخصيات وتفاعلات خاصة:
   - Bakery & Patisserie — `13-bakery-and-patisserie.md`
   - Café & Tea House — `14-cafe-and-tea-house.md`
   - Toy Store & Play Lab — `15-toy-store-and-play-lab.md`

**لا تضع المخبز أو المقهى أو متجر الألعاب كركن أو لوحة داخل مبنى السوق.** تُجمع أيقوناتها في خريطة Shopping District فقط، بينما تدخل كل مبنى وتلعبه كوجهة كاملة مستقلة.

## 4. Recurring cast and schedules

بائع السوق، منسق الأزياء، مصمم الأثاث. أما الخباز وطاقم المقهى وصاحب متجر الألعاب فلهم شخصيات وجداول خاصة في ملفات وجهاتهم المستقلة.

All named characters require individual daily schedule profiles. Reuse the schedule system in `DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md`; do not create generic shared schedules or simulate every off-screen NPC continuously.

## 5. Minimum 16 real interactions

Each item is a distinct action chain, not merely a hotspot or animation. Every chain needs a target, player action, visible feedback, outcome/state change, safe reset, stable interaction ID and localization keys.

1. استعراض رف مصنف ولمس غرض لعرض شكله واستخدامه.
2. استخدام قائمة تسوق مصورة للعثور على الأغراض المطلوبة.
3. فرز الفاكهة والخضار حسب اللون أو النوع.
4. وزن منتجات تمثيلية ووضعها في سلة قابلة لإعادة الاستخدام.
5. اختيار حقيبة تسوق وترتيب الأغراض داخلها.
6. الدفع بعملات لعب مكتسبة مع عرض السعر والرصيد بوضوح.
7. لعب دور البائع وترتيب واجهة عرض المنتجات.
8. تجربة طقم ملابس كامل في غرفة القياس.
9. اختيار إكسسوارات متوافقة مع الزي ومشاهدة الشخصية مباشرة.
10. مقارنة خامتين أو نقشين وحفظ المفضل في قائمة الرغبات.
11. تجربة لعبة في عرض قصير قبل وضعها بالمخزون.
12. حل لغز لعبة كبيرة القطع قبل اختيار مكان عرضها.
13. ترتيب قطعة أثاث في صالة العرض ومعاينتها في غرفة المنزل.
14. اختيار عينة جدار أو أرضية ومعاينتها في المنزل قبل اعتمادها.
15. إعداد سلة تسوق منزلية من قائمة مصورة، ثم توزيع المنتجات في أقسامها الصحيحة.
16. تجهيز طلب منزل جديد: اختيار قطعة أثاث وعينة جدار/أرضية، ثم إنشاء بطاقة معاينة تحفظ وتظهر عند العودة للمنزل.

## 6. Story connections and cross-space consequences

ترتبط بقصص N02 تبادل السلال وH09 غرفة الضيوف، مع وصلات واضحة إلى المخبز والمقهى ومتجر الألعاب المستقلة. حكايات H01/H02 تستخدم وصفات المنزل ولا تجعل المخبز شرطاً لها.

The space should support at least three stable story-hook IDs or meaningful cross-space links. Store outcomes as compact IDs/flags; do not log unlimited dialogue or per-frame activity.

## 7. Persistent world memory

مخزون المشتريات، قائمة المفضلات، وصفات مكتسبة، أثاث تم شراؤه بعملات اللعب، عناصر أضيفت للمنزل.

## 8. Art direction and production assets

منطقة سوق حضرية غنية بواجهات مستقلة لكل مبنى، مع فصل بصري واضح بين السوق الغذائي والأزياء والأثاث. المخبز والمقهى ومتجر الألعاب لها Art Direction وبيئاتها المنفصلة وفق ملفاتها، وليست امتداداً داخلياً مسطحاً للسوق.

Create an asset manifest with unique IDs, source/license, resolution, file format, transparent/background status, pivot/anchor, animation state, atlas grouping and reuse references. Use the established IMAGINIA Art Bible. Concept art is not a game-ready asset pack. Review assets in the actual game at phone resolution.

## 9. Child safety and accessibility

لا عمليات شراء بأموال حقيقية لفتح البيوت أو العناصر الأساسية، لا عدادات ندرة مضللة أو مؤقتات، الطعام تمثيلي وآمن، الأسعار والعملة واضحة.

Also provide large touch targets, readable icon-first navigation, reduced-motion/quiet options where relevant, localized Arabic/English/French UI, and no real-money requirement for core play or property progression.

## 10. Dependencies and reuse

مخزون وملابس وأثاث، نموذج شخصية هجين، اقتصاد اللعب، الحفظ.

Reuse the common player, character, schedule, world clock, inventory, earned-only economy, interaction engine, story registry, save and audio systems. Do not create parallel implementations for this space.

## 11. Acceptance criteria

16 تفاعلاً، تجربة وشراء العناصر يظهر في الخزانة والمنزل، لا شراء حقيقي، 3 مسارات متجر على الأقل تعمل، حفظ/reload، لا عناصر غير متوافقة مع rigs.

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
