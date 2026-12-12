# IMAGINIA — Learning Campus (CITY-03)

**Status:** Space specification for sequential production  
**Planning only:** This file does not mean the space is implemented or accepted.  
**Governing product vision:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master sequence:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Product purpose

مدرسة ومركز تعلم إبداعي للعب التمثيلي والاكتشاف وصنع المشاريع، لا نظام درجات واختبارات ضاغط.

## 2. Competitive benchmark and required differentiation

**What the market already has:** المدرسة والفصول والأنشطة التعليمية موجودة في Toca وAvatar. لا يمكن اعتبار وجود فصل وسبورة ميزة تنافسية.

**IMAGINIA's additional player value:** كل نشاط ينتج عملاً مادياً يبقى في العالم: نموذج، رسم، تجربة، كتاب مصور أو مشروع مشترك يمكن عرضه في البيت أو الساحة.

Before implementation, refresh this benchmark against current official competitor pages/store updates. Do not claim the feature is unique merely because it is in this brief. The differentiation must be proven through the interaction and memory outcomes below.

## 3. Zones and spatial layout

1. مدخل وخزائن حقائب.
2. فصل مرن قابل لإعادة الترتيب.
3. مختبر علوم وفنون آمن.
4. ركن قراءة ومكتبة صغيرة.
5. ساحة لعب خارجية وحديقة صفية.

## 4. Recurring cast and schedules

معلم/ة، مساعد، مجموعة زملاء بأشكال وشخصيات مختلفة؛ يظهر طفل يستخدم سماعة أذن بصورة طبيعية ضمن الطلاب، مع دعم بصري للنشاط.

All named characters require individual daily schedule profiles. Reuse the schedule system in `DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md`; do not create generic shared schedules or simulate every off-screen NPC continuously.

## 5. Minimum 16 real interactions

Each item is a distinct action chain, not merely a hotspot or animation. Every chain needs a target, player action, visible feedback, outcome/state change, safe reset, stable interaction ID and localization keys.

1. اختيار نشاط اختياري من لوحة مصورة دون جدول إلزامي أو عقوبة.
2. تعليق الحقيبة وترتيب أدوات مدرسية كبيرة وآمنة.
3. مطابقة حرف وصوت في اللغة المختارة مع خيار بصري لمن لا يستخدم الصوت.
4. تركيب كلمة من بطاقات حروف كبيرة قابلة للسحب.
5. حل نمط أرقام وأشكال باستخدام قطع ملموسة.
6. خلط ألوان أساسية في مختبر ألوان مرئي.
7. تجربة مغناطيسية مبسطة بقطع كبيرة مرئية.
8. زراعة بذرة في حوض الصف ووضع بطاقة اسم.
9. إنشاء رسم لمشاركته في ركن عرض الأعمال.
10. إنشاء إيقاع قصير باستخدام مؤثرات أصلية.
11. فرز بطاقات صور إلى الطبيعة والفن والنقل والمنزل.
12. مطابقة مصادر الضوء والظلال بلوحة تفاعلية.
13. بناء جسر من مكعبات كبيرة واختبار ثباته بصرياً.
14. تحضير صندوق غداء تمثيلي باختيارات صور متنوعة دون ادعاءات طبية أو غذائية.
15. لعبة رمي حلقات أو مسار حركة تعاوني في الساحة.
16. عرض مشروع مكتمل ودعوة زملاء لشاهدته بردود قصيرة معدة مسبقاً.

## 6. Story connections and cross-space consequences

تستضيف مغامرات تعليمية مستقبلية. لا تغيّر الحكايات الـ36 الحالية لإجبار المدرسة على الظهور فيها؛ أنشئ قصص المدرسة في حزمة مستقلة بعد اختبار الفضاء.

The space should support at least three stable story-hook IDs or meaningful cross-space links. Store outcomes as compact IDs/flags; do not log unlimited dialogue or per-frame activity.

## 7. Persistent world memory

ملف أعمال الطفل، رسومات معروضة، مشروع بناء، بذرة صفية تنمو، سجل أنشطة مكتمل.

## 8. Art direction and production assets

مدرسة دافئة ومليئة بأعمال الأطفال، فصل مرن، أدوات مختبر آمنة، مكتبة مصغرة وساحة خارجية. لا تستخدم شعارات مدارس حقيقية.

Create an asset manifest with unique IDs, source/license, resolution, file format, transparent/background status, pivot/anchor, animation state, atlas grouping and reuse references. Use the established IMAGINIA Art Bible. Concept art is not a game-ready asset pack. Review assets in the actual game at phone resolution.

## 9. Child safety and accessibility

لا درجات أو إحراج أو عقوبات أو اختبارات ضغط؛ لا ملفات شخصية واقعية؛ أنشطة اختيارية مع بدائل بصرية وصوتية ولمسية، وأهداف لمس كبيرة.

Also provide large touch targets, readable icon-first navigation, reduced-motion/quiet options where relevant, localized Arabic/English/French UI, and no real-money requirement for core play or property progression.

## 10. Dependencies and reuse

نظام الشخصيات والجدولة، أنشطة مصغرة، حفظ مقتنيات وأعمال، التوطين.

Reuse the common player, character, schedule, world clock, inventory, earned-only economy, interaction engine, story registry, save and audio systems. Do not create parallel implementations for this space.

## 11. Acceptance criteria

16 تفاعلاً مختلفاً، كل نشاط يترك نتيجة مرئية، لا ضغط وقت، حفظ الأعمال، تمثيل شامل طبيعي، اختبار هاتف وسطح مكتب.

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
