# فيديو صفحة متابعة المريض (Remotion)

مصدر قابل للتعديل فقط. **لا يُحفظ هنا** الفيديو الناتج ولا اللقطات ولا الصوت ولا `node_modules` (كبيرة وتُولَّد من جديد). المجلد خارج `shared-files.json` فلا يصل العملاء.

المواصفات: عمودي 1080×1920، 30 إطاراً/ث، ≈94 ثانية، صوت شرح + مؤثرات (نقرات وهمسات، **بلا موسيقى**) + ترجمة سفلية بخط Cairo.

## إعادة البناء من الصفر
1. **التثبيت** في مجلد عمل خارج المستودع: انسخ هذا المجلد ثم `npm i`، وأنشئ `public/` وضع فيها `cairo-arabic.woff2` و`cairo-latin.woff2` من `assets/fonts/`.
2. **اللقطات** (من الصفحة الحقيقية على قاعدة محلية مؤقتة وأسماء تجريبية): تحتاج `pg` وPostgreSQL 16 كما في `scripts/test-ruqya-followup.js`:
   `NODE_PATH=/opt/node-tools/node_modules:<مجلد pg> SHOTS=<مجلد>/shots node capture.js` ثم انسخ `shots/*.png` و`shots/meta.json` إلى `public/`. **حدّث اللقطات بعد أي تغيير في تصميم الصفحة.**
3. **الصوت**: `python3 tts.py Charon` (يستعمل خدمة Gemini للكلام عبر البروكسي؛ النص تسويقي فقط، لا بيانات مرضى) ← `audio/<مشهد>.wav`. لا تضع جملة توجيه قبل النص: يقرؤها الصوت. ثم قصّ الصمت وطبّع المستوى (أمر ffmpeg في الجلسة الأصلية: `silenceremove` من الطرفين + `loudnorm=I=-16`) إلى `audio/<مشهد>.t.wav`، ثم `python3 prep.py` يضبط السرعة (×1.2) ويكتب `public/audio/*.wav` و`src/timing.json` (مدة كل مشهد وتوقيت الترجمة).
4. **المؤثرات** (`public/audio/`): `tap.wav` نقرة، `whoosh.wav`/`swish.wav` همسة، `pop.wav` فرقعة قصيرة؛ تُولَّد بـffmpeg (ضجيج وردي بمرشّح، وجيب قصير). لا ألحان.
5. **التصيير**: `npx remotion render src/index.ts Promo out/promo.mp4 --browser-executable=<chromium> --chrome-mode=headless-shell --codec=h264 --crf=18 --concurrency=4 --audio-codec=aac` (متصفح Playwright الجاهز: `/opt/pw-browsers/chromium-*/real/chrome-linux64/chrome`). لقطة اختبار: `npx remotion still src/index.ts Promo out/f.png --frame=800`. التصيير الكامل ≈ 12 دقيقة على 4 أنوية.

## أين أعدّل
- النصوص والعناوين: `src/Promo.tsx` (`BASE`) والشرح الصوتي في `tts.py` (`LINES`) ثم أعد توليد الصوت و`prep.py`.
- مواضع الضغطات والتبدّل بين اللقطات: دالة `Content` في `src/Promo.tsx` (الأزمنة نسبية إلى مدة المشهد `OD`).
- شارات أسفل الهاتف: `ChipSeq` في `Promo`. المؤثرات: `SceneSfx`.

## ملاحظات
- أسماء المرضى والأرقام في اللقطات تجريبية؛ لا تصوّر مريضاً حقيقياً.
- الأرقام بالأرقام العادية (200 دج) بطلب صاحب المتجر.
- لم يُسمَع الصوت المولَّد قبل التسليم الأول؛ راجع النطق عند كل توليد.
