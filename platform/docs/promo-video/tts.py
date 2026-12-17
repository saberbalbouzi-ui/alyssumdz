import json,base64,subprocess,sys,urllib.request,os
LINES={
"intro":"مرحباً بك في صفحة متابعة الحالة. برنامجك العلاجي اليومي، كله في صفحة واحدة، تفتحها من هاتفك.",
"link":"يصلك رابط خاص باسمك عبر المسنجر أو واتساب. تفتحه بلمسة واحدة، بلا تسجيل ولا كلمة سر.",
"howto":"في أعلى الصفحة تجد طريقة الاستعمال: خمس خطوات قصيرة، تشرح لك المراحل، والانتقال بينها، والتعليق.",
"stages":"مراحل اليوم مرتبة، من صلاة الفجر إلى قيام الليل. وتُفتح كل مرحلة بعد حسم المرحلة التي قبلها.",
"mark":"عند كل مرحلة، اضغط تمّت، وسجّل الساعة التي أنجزتها فيها. أو اضغط مؤجّلة، أو لم أنجزها. فتُفتح لك المرحلة التالية.",
"comment":"وإن ظهرت لك أعراض خاصة، أو كان عندك استفسار، فاكتب تعليقاً تحت المرحلة. وسيردّ عليك الشيخ.",
"score":"ودرجتك تُحسب آلياً بحسب التزامك. تمّت بدرجة كاملة، ومؤجّلة بنصف الدرجة، ولم أنجزها بصفر.",
"submit":"وفي آخر اليوم، أرسل يومك إلى الشيخ ليراجعه، ويصادق عليه.",
"shop":"وفي الصفحة متجر صغير لمنتجات الرقية. أضف ما تريد إلى السلة، وسيُخصم مئتا دينار عن كل منتج ابتداءً من المنتج الثاني. ثم أكمل طلبك عبر المسنجر أو واتساب، دون أن تغادر الصفحة.",
"sheikh":"أما الشيخ، فيتابع من هاتفه، ويرى تقدّمك، ويردّ على تعليقك، ويصادق على يومك.",
"install":"وعند أول فتح، تظهر لك نافذة تدعوك إلى تثبيت الصفحة على هاتفك، لتعود إليها بسهولة كل يوم.",
"outro":"ابدأ رحلتك اليوم. اطلب باقتك، وستصلك صفحة متابعتك الخاصة باسمك. شفى الله كل مريض ومريضة.",
}
VOICE=sys.argv[1] if len(sys.argv)>1 else "Charon"
STYLE=""
only=sys.argv[2:] 
for k,t in LINES.items():
    if only and k not in only: continue
    body={"contents":[{"parts":[{"text":STYLE+t}]}],"generationConfig":{"responseModalities":["AUDIO"],"speechConfig":{"voiceConfig":{"prebuiltVoiceConfig":{"voiceName":VOICE}}}}}
    req=urllib.request.Request("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent",data=json.dumps(body).encode(),headers={"Content-Type":"application/json"})
    try:
        d=json.load(urllib.request.urlopen(req,timeout=120))
        b=d["candidates"][0]["content"]["parts"][0]["inlineData"]["data"]
    except Exception as e:
        print(k,"ERR",str(e)[:200]); continue
    open(f"audio/{k}.pcm","wb").write(base64.b64decode(b))
    subprocess.run(["ffmpeg","-v","error","-y","-f","s16le","-ar","24000","-ac","1","-i",f"audio/{k}.pcm",f"audio/{k}.wav"])
    print(k,"ok")
