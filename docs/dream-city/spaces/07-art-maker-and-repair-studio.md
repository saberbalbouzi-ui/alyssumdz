# IMAGINIA — Art, Maker & Repair Studio (CITY-07)

**Status:** Space specification for sequential production  
**Planning only:** This file does not mean the space is implemented or accepted.  
**Governing product vision:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master sequence:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Product purpose

أهم فضاء إبداعي جديد: لا يستهلك الطفل المحتوى فقط، بل يصنع أغراضاً قابلة للاستخدام وتؤثر في المنزل والمدينة.

## 2. Competitive benchmark and required differentiation

**What the market already has:** Miga وToca يتيحان حرية صناعة القصص وتنسيق المساحات؛ PK XD Builder يتيح إنشاء تجارب وألعاب. لذا لا ندّعي أن مجرد الرسم ميزة جديدة.

**IMAGINIA's additional player value:** مخرجات التصنيع تصبح عناصر حقيقية في مخزون الطفل وتُستخدم في غرفه أو الساحة أو المناسبات، مع خطوات صنع محفوظة ومتصلة بالحكايات.

Before implementation, refresh this benchmark against current official competitor pages/store updates. Do not claim the feature is unique merely because it is in this brief. The differentiation must be proven through the interaction and memory outcomes below.

## 3. Zones and spatial layout

1. طاولة رسم وتلوين.
2. طاولة قص/لصق ورقي بأدوات آمنة.
3. منطقة بناء وتركيب.
4. محطة إصلاح ألعاب وأثاث صغير بمساعدة شخصية بالغة.
5. رف عرض ومخزن أعمال.

## 4. Recurring cast and schedules

فنان/ة، صانع/ة، مساعد إصلاح، زوار من الأسرة والجيران. لا أدوات خطرة في متناول الطفل.

All named characters require individual daily schedule profiles. Reuse the schedule system in `DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md`; do not create generic shared schedules or simulate every off-screen NPC continuously.

## 5. Minimum 16 real interactions

Each item is a distinct action chain, not merely a hotspot or animation. Every chain needs a target, player action, visible feedback, outcome/state change, safe reset, stable interaction ID and localization keys.

1. اختيار لوحة ألوان ورسم أشكال كبيرة على ورقة.
2. تركيب ملصقات ورقية على بطاقة ترحيب.
3. تصميم ملصق مناسبة من عناصر مصورة.
4. صنع طائرة ورقية من ورق وزخارف ثم إضافتها للمخزون.
5. تركيب مجسم بيت من قطع كبيرة ومطابقة مخططه.
6. بناء برج أو جسر من وحدات آمنة واختبار ثباته.
7. صنع إطار صورة واختيار صورة لعبة محفوظة داخلياً.
8. تزيين أصيص نبات وإرساله إلى المنزل أو الحديقة.
9. إعداد لافتة لمتجر أو حدث واختيار مكان عرضها.
10. إصلاح لعبة مكسورة افتراضياً باختيار قطع مطابقة؛ الأدوات الخطرة يتولاها البالغ.
11. إعادة استخدام صندوق كمنظم ألعاب بتصميمه ولصقه.
12. صنع دمية ورقية مع اختيار ملابسها ووجهها.
13. تركيب لوحة فسيفساء من قطع ملونة كبيرة.
14. اختيار خامة ونقش لوسادة أو سجادة منزلية.
15. صنع بطاقة شكر لجار وربطها بقصة مناسبة.
16. عرض عمل مكتمل على رف المعرض واختيار اسمه ورمزه.

## 6. Story connections and cross-space consequences

N01 بطاقة الترحيب، N09 جدار صور المجتمع، N11 عربة الألعاب، N12 زينة الحي، H05 صورة العائلة، H08 حصن البطانيات، G11 معرض الحديقة.

The space should support at least three stable story-hook IDs or meaningful cross-space links. Store outcomes as compact IDs/flags; do not log unlimited dialogue or per-frame activity.

## 7. Persistent world memory

وصفات صنع/blueprints، الأغراض النهائية، مكان العرض، إهداءات الجيران. تحفظ معرفات العناصر والاختيارات لا سجل كل حركة يد.

## 8. Art direction and production assets

مواد ورقية وقماش وخشب وكرتون بخامات مختلفة، أدوات كبيرة آمنة، رفوف مليئة بأعمال متنوعة، واجهة صنع واضحة، كل ناتج قابل للتصدير إلى عنصر لعبة وليس صورة مسطحة فقط.

Create an asset manifest with unique IDs, source/license, resolution, file format, transparent/background status, pivot/anchor, animation state, atlas grouping and reuse references. Use the established IMAGINIA Art Bible. Concept art is not a game-ready asset pack. Review assets in the actual game at phone resolution.

## 9. Child safety and accessibility

لا مقصات حادة/مسدسات غراء/أدوات كهربائية للطفل؛ كل الإصلاحات الخطرة يتحكم بها بالغ داخل الأنيميشن. لا رفع صور أو نشر عام.

Also provide large touch targets, readable icon-first navigation, reduced-motion/quiet options where relevant, localized Arabic/English/French UI, and no real-money requirement for core play or property progression.

## 10. Dependencies and reuse

نظام أصول modular، مخزون، نظام placement في المنزل والحي، metadata للأغراض والحفظ.

Reuse the common player, character, schedule, world clock, inventory, earned-only economy, interaction engine, story registry, save and audio systems. Do not create parallel implementations for this space.

## 11. Acceptance criteria

16 سلسلة صنع/إصلاح، على الأقل 8 مخرجات قابلة للاستخدام في فضاءات أخرى، حفظ وإعادة استخدام، جودة لمس الهاتف، لا أصول مشوهة.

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
