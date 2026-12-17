import json,re,subprocess,math
exec(open('tts.py',encoding='utf-8').read().split("VOICE=")[0])   # LINES
ORDER=["intro","link","howto","stages","mark","comment","score","submit","shop","sheikh","install","outro"]
LEAD=12; TAIL=16; FPS=30; TEMPO=1.2
out={}
for k in ORDER:
    subprocess.run(["ffmpeg","-v","error","-y","-i",f"audio/{k}.t.wav","-af",f"atempo={TEMPO}","-ar","44100",f"public/audio/{k}.wav"],check=True)
    d=float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f"public/audio/{k}.wav"]))
    nf=d*FPS
    dur=int(math.ceil(LEAD+nf+TAIL))
    text=LINES[k]
    # عبارات الترجمة
    ph=[p.strip() for p in re.split(r'(?<=[،.؟:])\s+',text) if p.strip()]
    chunks=[]
    for p in ph:
        w=p.split()
        if len(w)>7:
            h=math.ceil(len(w)/2); chunks+= [" ".join(w[:h])," ".join(w[h:])]
        else: chunks.append(p)
    wts=[len(c)+(6 if c[-1] in "،.؟:" else 0) for c in chunks]
    tot=sum(wts); t=LEAD; subs=[]
    for c,wt in zip(chunks,wts):
        n=nf*wt/tot; subs.append({"text":c.rstrip("،"),"s":round(t),"e":round(t+n)}); t+=n
    out[k]={"dur":dur,"audio":round(d,2),"lead":LEAD,"subs":subs}
    print(k,round(d,1),dur,len(subs))
json.dump(out,open("src/timing.json","w"),ensure_ascii=False,indent=1)
print("total frames",sum(v["dur"] for v in out.values()),"= %.1fs"%(sum(v["dur"] for v in out.values())/FPS))
