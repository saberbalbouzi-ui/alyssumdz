/* «NAHT — مولّد أسماء العلامات التجارية»: إضافة تخترع أسماء علامات تجارية جديدة سهلة النطق وغير مبتذلة (قواعد صوتية إنجليزية)،
   مع معاينة العلامة الأم ومنتجاتها الفرعية وتركيبات النطاق، واختبار النطق، وقائمة مختصرة تُحفظ وتُصدَّر.
   العناوين بالعربية مع الإنجليزية؛ الأسماء المولَّدة تبقى لاتينية دائماً. تعمل كلها داخل المتصفح بلا شبكة ولا مفاتيح.
   القائمة المختصرة تُحفظ بالمفتاح alyssum_naht_shortlist (يُزامَن عبر PrivSync). المحرّك الصوتي (التوليد) دوال نقية تُختبر بـ scripts/test-naht.js. */
const AdminNaht = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tr = s => { try { return typeof AdminI18n !== "undefined" && AdminI18n.t ? AdminI18n.t(s) : s; } catch (e) { return s; } };
  const toast = t => { try { if (typeof Admin !== "undefined" && Admin.toast) return Admin.toast(t); } catch (e) { } try { alert(t); } catch (e) { } };
  const K_FAV = "alyssum_naht_shortlist";

  /* ───────── 1) المخزون الصوتي ───────── */
  const PRIMARY_C = ["b", "d", "f", "k", "l", "m", "n", "r", "s", "t", "v", "z"], SECOND_C = ["g", "h", "p", "w"], SOFT_C = ["l", "m", "n", "r", "s", "v"];
  const VOWELS = ["a", "e", "i", "o", "u"], W_VOWELS = ["a", "a", "e", "e", "o", "o", "i", "i", "u"];
  const END_CL = ["sk", "lm", "lt", "rk", "nt", "nd", "st", "lk", "rm", "rn", "ld", "kt", "lf", "nk", "rv", "sm", "lv"];
  const MED_CL = ["sk", "br", "tr", "vr", "lm", "lv", "nv", "rv", "st", "kt", "lt", "dr", "kr", "mr", "nr", "sl", "vl", "kl", "fr", "gr"];
  const CLICHE = ["ify", "ly", "io", "ix", "ora", "tra", "hub", "ai", "oo", "app", "tech", "ex", "ux", "ax", "ox", "sy", "ea", "ia", "eo"];
  const FORBID = ["aa", "ee", "ii", "oo", "uu", "ae", "ao", "eo", "eu", "iu", "oa", "oe", "oi", "ua", "ue", "ui", "uo",
    "bk", "bp", "bv", "bz", "dk", "dp", "dt", "fb", "fd", "fg", "fk", "fp", "fv", "fz", "gb", "gd", "gf", "gk", "gp", "gv", "gz",
    "hb", "hd", "hf", "hg", "hk", "hl", "hm", "hn", "hp", "hr", "hs", "ht", "hv", "hz", "kb", "kd", "kf", "kg", "kp", "kv", "kz",
    "pb", "pd", "pf", "pg", "pk", "pv", "pz", "tb", "td", "tf", "tg", "tk", "tp", "tv", "tz", "vb", "vd", "vf", "vg", "vk", "vp", "vt", "vz",
    "wb", "wd", "wf", "wg", "wk", "wp", "wt", "wv", "wz", "zb", "zd", "zf", "zg", "zk", "zp", "zt", "zv", "xq", "qx", "qj", "jq"];
  const PAT_AR = { sharp: "حاد وقصير", balanced: "متوازن", vowelStart: "معماري", smooth: "ناعم وبسيط" };
  const SUBS = ["Store", "Pay", "AI", "Cloud", "Ship"], EXTS = [".com", ".net", ".io", ".app", ".co", ".dz"];
  const PRESET = "nova, sage, kiran, orion, lumen";

  const DEF = () => ({ letters: "", letterMode: "has", desc: "", words: "", field: "any", pattern: "mixed", length: "any", ending: "consonant", seedText: "", seedMode: "blend", startLetter: "", antiCliche: true, quality: true });
  const S = Object.assign(DEF(), { favs: [], items: [], active: null, fav: false });
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  const isV = c => VOWELS.includes(String(c).toLowerCase());
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  const breakdown = w => w.toLowerCase().split("").map(c => isV(c) ? "V" : "C").join("-");

  /* مجالات العلامة: كل مجال جذوع لاتينية موحية (roots) ولواحق (tails) ومنتجات فرعية (subs) تُستعمل في تركيب الأسماء؛ وما لا يتّسع منها يعود للتوليد الصوتي المنحاز لحروف المجال */
  const DOM_RAW = [
    ["ecom", "تجارة إلكترونية ومتاجر", "mer,vend,mark,kar,trad,bas,kom,ofer", "va,lo,to,ro,ka,vi,na,zo,mo", "Shop,Pay,Ship,Deals,Club"],
    ["fashion", "أزياء وملابس", "mod,ves,tex,sty,fas,lin,sil,kut", "ra,ne,vi,la,mo,ta,sa,el", "Wear,Studio,Atelier,Collection,Club"],
    ["beauty", "تجميل وعناية بالبشرة", "bel,glo,lum,ros,ner,sel,ven,ama", "ra,na,la,ne,mi,se,lle,vi", "Skin,Glow,Care,Studio,Club"],
    ["perfume", "عطور وبخور", "amb,ess,aro,ner,mir,sand,flor,vel", "ra,na,vi,la,ne,mo,sa,el", "Parfums,Atelier,Oud,Essence,Club"],
    ["health", "صحة وعافية", "vit,sal,cur,vig,san,ner,hel,vita", "va,na,ra,ta,vi,mo,sa,len", "Care,Clinic,Plus,Life,Lab"],
    ["medical", "طب وصيدلة", "far,med,kur,sal,vit,ner,pax,sana", "ma,ra,ta,vi,no,la,sen,vo", "Pharma,Clinic,Care,Labs,Plus"],
    ["herbal", "أعشاب ومنتجات طبيعية", "her,flor,bot,ter,nat,sev,ver,rad", "ra,na,vi,la,mo,sa,den,ni", "Naturals,Garden,Roots,Pure,Market"],
    ["food", "أغذية ومطاعم", "gus,sav,nom,cib,pan,sal,mel,bon", "to,ra,lo,na,vi,mo,ro,ni", "Kitchen,Menu,Fresh,Delivery,Club"],
    ["coffee", "قهوة وحلويات ومشروبات", "caf,kaf,mok,bru,tas,dol,cre,arom", "ra,to,ni,lo,mi,va,ro,sa", "Roast,Bar,Beans,Cup,Club"],
    ["agri", "زراعة وإنتاج خام", "agr,ter,sem,flor,rad,ver,kol,bru", "ra,na,vo,la,sa,mo,den,ta", "Farm,Harvest,Fields,Seeds,Market"],
    ["tech", "تقنية وبرمجيات", "dat,nex,byt,kod,log,sin,vek,ner", "vo,ta,ro,ka,ron,sa,mo,ni", "Cloud,Core,Labs,Pro,API"],
    ["ai", "ذكاء اصطناعي وبيانات", "cog,neu,syn,min,sen,log,nov,ori", "ta,ra,vo,mo,ni,sa,len,ro", "Mind,Labs,Core,Agent,API"],
    ["fintech", "مال وبنوك ودفع", "fin,kap,nom,ban,aur,zen,ver,sol", "ta,ro,va,ni,ko,mo,ren,la", "Pay,Wallet,Capital,Credit,Pro"],
    ["edu", "تعليم وتدريب", "sap,doc,lur,lex,sko,ment,edu,sag", "ra,ni,ta,vi,lo,ma,ren,to", "Academy,Learn,Campus,Course,Club"],
    ["travel", "سفر وسياحة", "vor,via,nav,ter,tur,mar,ori,kel", "ra,vo,ta,lo,na,mi,ven,sa", "Trips,Stays,Tours,Guide,Go"],
    ["realty", "عقارات وبناء", "dom,kas,ter,urb,lot,mur,bas,ped", "ra,vo,ta,lan,mor,vi,den,na", "Homes,Estate,Realty,Build,Living"],
    ["auto", "سيارات ونقل", "vel,mot,kin,aut,ron,tor,vek,dri", "ra,vo,ta,no,mak,ro,ven,sa", "Motors,Drive,Garage,Parts,Rent"],
    ["sport", "رياضة ولياقة", "vig,ener,kin,for,pul,tor,ath,ren", "ra,vo,ta,ko,no,sa,mo,len", "Fit,Gym,Active,Club,Gear"],
    ["kids", "أطفال وألعاب", "bam,lil,pip,tin,nin,mim,kub,zip", "bo,mi,lo,ni,to,pa,ku,mo", "Kids,Toys,Play,Learn,Club"],
    ["home", "أثاث وديكور ومنزل", "dom,kas,nid,tek,mur,lin,sol,loft", "ra,vo,na,la,ro,ma,vi,so", "Home,Decor,Living,Studio,Market"],
    ["jewel", "مجوهرات وإكسسوارات", "aur,gem,lux,ori,sol,ner,bril,kor", "ra,na,vi,la,ne,ta,ren,mo", "Jewels,Atelier,Gold,Collection,Club"],
    ["electro", "إلكترونيات وأجهزة", "vol,amp,kir,ele,mik,tek,oma,nex", "ro,vo,ta,ka,ron,sa,mo,ni", "Tech,Store,Gear,Smart,Service"],
    ["media", "تصوير وتصميم وإعلام", "lum,kad,pix,vis,ima,sin,kro,len", "ra,vo,ta,lo,na,mi,sa,ro", "Studio,Media,Films,Creative,Labs"],
    ["gaming", "ألعاب فيديو وترفيه", "ark,nex,vor,kra,zen,bol,rex,tur", "ra,vo,ta,ko,no,sa,mo,len", "Games,Play,Arena,Studio,Club"],
    ["marketing", "تسويق وإعلان", "vir,buz,kam,pro,mark,sig,nov,kli", "ra,vo,ta,lo,na,mi,sa,ro", "Ads,Media,Growth,Studio,Agency"],
    ["logistics", "لوجستيات وتوصيل", "vek,mov,rut,kar,nav,tran,expe,ven", "ra,vo,ta,lo,no,mi,sa,ro", "Ship,Fleet,Express,Track,Cargo"],
    ["industry", "صناعة ومعدات", "fer,ind,for,tek,mak,kon,tor,vol", "ra,vo,ta,lo,no,mi,sa,ron", "Industries,Works,Tools,Systems,Supply"],
    ["energy", "طاقة وبيئة", "sol,ene,vol,eko,lum,ter,gre,ner", "ra,vo,ta,lo,na,mi,sa,ron", "Energy,Solar,Power,Green,Grid"],
    ["legal", "خدمات قانونية واستشارات", "lex,jus,kon,sap,ver,nor,bal,fid", "ra,vo,ta,lo,na,mi,sa,ren", "Advisors,Legal,Partners,Consulting,Group"],
    ["events", "مناسبات وهدايا", "fes,gal,ven,don,lum,bel,kel,ami", "ra,vo,ta,lo,na,mi,sa,ro", "Events,Gifts,Studio,Planner,Club"],
    ["pets", "حيوانات أليفة", "pet,kan,fel,nik,lup,pal,bru,mio", "ra,vo,ta,lo,na,mi,sa,ro", "Pets,Care,Food,Vet,Club"],
    ["services", "خدمات منزلية وصيانة", "ser,kas,pul,kle,ren,nid,bri,tek", "ra,vo,ta,lo,na,mi,sa,ro", "Care,Pro,Repair,Clean,Go"],
    ["books", "كتب ونشر وثقافة", "lib,lex,nar,ver,sag,pag,sko,min", "ra,vo,ta,lo,na,mi,sa,ro", "Books,Press,Studio,Library,Club"],
    ["wellbeing", "تنمية بشرية وصحة نفسية", "ment,ani,sere,kal,pax,sen,lum,vit", "ra,vo,ta,lo,na,mi,sa,ro", "Mind,Coach,Care,Space,Club"],
  ];
  const DOMS = DOM_RAW.map(([id, ar, roots, tails, subs]) => ({ id, ar, roots: roots.split(","), tails: tails.split(","), subs: subs.split(",") }));
  const DOM = Object.fromEntries(DOMS.map(d => [d.id, d]));
  const domOf = st => (st && st.field && st.field !== "any") ? DOM[st.field] || null : null;
  const patOf = w => w.length <= 4 ? "sharp" : isV(w[0]) ? "vowelStart" : isV(w[w.length - 1]) ? "smooth" : "balanced";

  /* التعرّف على المجال من وصف حر (عربي/فرنسي/إنجليزي) بكلمات مفتاحية؛ محلي بلا ذكاء اصطناعي. الكلمات العربية مكتوبة مُطبَّعة (ة←ه، أإآ←ا، ى←ي) */
  const KW = {
    ecom: "تجار متجر متاجر بيع بايع تسوق منتجات دروبشيبينغ ecommerce shop store boutique vente commerce dropshipping retail",
    fashion: "ازياء ملابس لباس فستان حذاء احذيه جزم قميص حقايب حقائب موضه عبايه حجاب mode vetement habille chaussure fashion clothing shoes dress sac apparel",
    beauty: "تجميل مكياج بشره عنايه شعر كريم صالون ماسك beaute maquillage peau soin cheveux cosmetique beauty skincare makeup salon cosmetics",
    perfume: "عطر عطور بخور عود مسك parfum encens oud perfume fragrance",
    health: "صحه عافيه تغذيه حميه مكملات فيتامين رجيم sante bien-etre nutrition complement vitamine health wellness diet supplement",
    medical: "طب طبي طبيب صيدليه دواء عياده مستشفي اسنان medecin pharmacie clinique dentiste medical doctor pharmacy clinic dental",
    herbal: "اعشاب عشب طبيعي عسل زيوت زيت نباتات عضوي herbe plante naturel miel huile bio organique herbal honey natural oil",
    food: "اغذيه طعام مطعم وجبات اكل مخبز حلويات cuisine restaurant repas nourriture alimentation boulangerie food meal bakery catering",
    coffee: "قهوه مقهي حلويات شاي مشروبات عصير كافيه cafe the boisson jus patisserie coffee tea drinks juice dessert",
    agri: "زراعه مزرعه فلاحه بذور محاصيل ثمار تمور فلاح agriculture ferme semence recolte dattes farm crops seeds",
    tech: "تقنيه برمجه برمجيات موقع تطبيق تطبيقات سحابه ويب تكنولوجيا logiciel application informatique developpement site web software app saas cloud tech code developer",
    ai: "ذكاء اصطناعي بيانات روبوت ia intelligence artificielle donnee machine learning ai data robot chatbot",
    fintech: "ماليه مال بنك بنوك دفع محفظه تمويل استثمار تامين قرض عمله رقميه finance banque paiement investissement assurance credit fintech payment bank wallet insurance loan crypto",
    edu: "تعليم تدريب دورات مدرسه جامعه تكوين دروس اكاديميه كورس education formation ecole universite cours apprentissage training school course academy learning tutor",
    travel: "سفر سياحه رحلات فندق حجز عمره حج سفريات voyage tourisme hotel vol reservation travel tourism trip flight booking",
    realty: "عقار عقارات بناء مقاول شقق ايجار اراضي immobilier construction appartement location terrain real estate property building",
    auto: "سيارات سياره مركبات قطع غيار ورشه تاجير voiture automobile garage piece detachee moto car auto vehicle parts",
    sport: "رياضه لياقه جيم تمارين كمال اجسام sport fitness musculation gym coaching workout",
    kids: "اطفال طفل العاب رضع حضانه bebe enfant jouet jouets puericulture kids baby toys children",
    home: "اثاث ديكور منزل مطبخ غرف اواني ستاير ستائر مفروشات meuble decor decoration maison furniture home interior",
    jewel: "مجوهرات ذهب فضه خواتم اكسسوارات ساعات سلاسل bijou bijoux argent bague accessoire montre jewelry gold silver watch ring",
    electro: "الكترونيات اجهزه هواتف هاتف حاسوب كمبيوتر شاحن سماعات electronique telephone ordinateur appareil chargeur electronics phone computer gadget",
    media: "تصوير تصميم اعلام فيديو مونتاج استوديو جرافيك هويه photo photographie design graphisme video montage studio media photography graphic",
    gaming: "العاب فيديو ترفيه بلايستيشن جيمنج جيمر jeu jeux gaming game gamer esport console",
    marketing: "تسويق اعلان اعلانات حمله سوشيال ميديا marketing publicite campagne reseaux sociaux ads advertising seo agency agence",
    logistics: "لوجستيات توصيل شحن نقل بريد شحنات توزيع livraison logistique transport expedition colis delivery shipping logistics courier cargo",
    industry: "صناعه مصنع معدات الات تصنيع مواد industrie usine equipement machine fabrication manufacturing factory equipment tools",
    energy: "طاقه شمسيه كهرباء بيئه تدوير energie solaire electricite environnement recyclage energy solar power green environment",
    legal: "قانون قانونيه محام محاماه استشارات استشاره محاسبه ضرائب avocat juridique conseil consulting comptabilite fiscalite legal lawyer consultant accounting tax",
    events: "مناسبات هدايا حفلات اعراس تنظيم زفاف تغليف evenement cadeau cadeaux mariage fete organisation event gift wedding party planner",
    pets: "حيوانات اليفه قطط كلاب طيور بيطري animaux chien chat veterinaire pet pets dog cat vet",
    services: "خدمات منزليه صيانه تنظيف سباكه كهربايي اصلاح نجار entretien nettoyage plomberie reparation menage maintenance cleaning repair plumber",
    books: "كتب كتاب نشر مكتبه ثقافه قصص مجلات livre edition librairie culture book books publishing library magazine",
    wellbeing: "تنميه بشريه نفسيه نفسي تطوير الذات كوتش يوغا تامل developpement personnel coaching psychologie mental yoga meditation mindfulness therapy coach wellbeing",
  };
  const norm = x => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\u064b-\u065f\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/[^a-z\u0600-\u06ff0-9\s-]/g, " ");
  const KWN = Object.fromEntries(Object.entries(KW).map(([k, v]) => [k, [...new Set(norm(v).split(/\s+/).filter(w => w.length >= 3))]]));
  /* يُرجع {id, alts:[id…]}: الأعلى نقاطاً (التجارة العامة أخفّ وزناً كي يغلب المجال المتخصّص)، أو {id:null} */
  function detectField(text) {
    const toks = norm(text).split(/\s+/).map(w => w.replace(/^ال/, "")).filter(w => w.length >= 3), sc = [];
    DOMS.forEach((D, ix) => { let n = 0; toks.forEach(t => { if (KWN[D.id].some(k => t === k || t.startsWith(k) || (t.length >= 4 && k.startsWith(t)) || (k.length >= 5 && t.includes(k)))) n++; }); if (n) sc.push({ id: D.id, n: D.id === "ecom" ? n * .9 : n, ix }); });
    sc.sort((a, b) => b.n - a.n || a.ix - b.ix);
    return sc.length ? { id: sc[0].id, alts: sc.slice(1, 4).map(x => x.id) } : { id: null, alts: [] };
  }
  /* كلمات المستخدم اللاتينية ← جذوع (3–4 أحرف) تدخل في الأسماء بوزن أعلى من جذوع المجال */
  const GEN_TAILS = ["ra", "vo", "ta", "lo", "na", "mi", "sa", "ro", "vi", "el", "ko", "ni"];
  function userRoots(st) {
    const out = []; String(st.words || "").toLowerCase().replace(/[^a-z]+/g, " ").split(" ").filter(w => w.length >= 2).slice(0, 8).forEach(w => { out.push(w.slice(0, Math.min(w.length, 4))); if (w.length >= 5) out.push(w.slice(0, 3)); });
    return [...new Set(out)];
  }
  function effDom(st) {
    const D = domOf(st), UR = userRoots(st); if (!D && !UR.length) return null;
    return { roots: [...(D ? D.roots : []), ...UR, ...UR, ...UR], tails: D ? D.tails : GEN_TAILS };
  }

  /* ───────── 2) محرّك التوليد (نقي: يقرأ الحالة S فقط) ───────── */

  /* الحروف المحددة: has = يحتوي كلها، only = منها فقط، avoid = تتجنّبها. قيد صلب يُطبَّق على كل اسم (fits) ويوجّه المخزون الصوتي */
  const letterSet = st => [...new Set(String((st && st.letters) || "").toLowerCase().replace(/[^a-z]/g, "").split(""))];
  function fits(name, st) {
    const w = name.toLowerCase(); if (!/[aeiou]/.test(w) || !/[^aeiou]/.test(w)) return false;      // اسم بلا علّة أو بلا ساكن غير منطوق
    const L = letterSet(st); if (!L.length) return true; const m = st.letterMode || "has";
    if (m === "only") return [...w].every(c => L.includes(c));
    if (m === "avoid") return ![...w].some(c => L.includes(c));
    return L.every(c => w.includes(c));
  }
  function letterPools(c, v, st) {
    const L = letterSet(st); if (!L.length) return { c, v }; const m = st.letterMode || "has";
    if (m === "only") { const lc = L.filter(x => !isV(x)), lv = L.filter(isV); c = c.filter(x => L.includes(x)); v = v.filter(x => L.includes(x)); if (!c.length) c = lc; if (!v.length) v = lv; }
    else if (m === "avoid") { c = c.filter(x => !L.includes(x)); v = v.filter(x => !L.includes(x)); }
    else { const lc = L.filter(x => !isV(x)), lv = L.filter(isV); c = [...lc, ...lc, ...lc, ...c]; v = [...lv, ...lv, ...lv, ...v]; }
    return { c, v };
  }
  const clusterOk = (x, st) => { const L = letterSet(st); if (!L.length) return true; const m = st.letterMode || "has"; return m === "only" ? [...x].every(c => L.includes(c)) : m === "avoid" ? ![...x].some(c => L.includes(c)) : true; };
  function parseSeed(st) {
    const u = [...new Set(String(st.seedText || "").toLowerCase().replace(/[^a-z]/g, "").split(""))];
    return { has: u.length > 0, sc: u.filter(c => !isV(c)), sv: u.filter(c => isV(c)) };
  }
  function pools(pattern, st) {
    const { has, sc, sv } = parseSeed(st), base = pattern === "smooth" ? SOFT_C : [...PRIMARY_C, ...PRIMARY_C, ...SECOND_C];
    let c = [...base], v = [...W_VOWELS];
    const D = effDom(st);
    if (D && !has) { const L = D.roots.join("").split(""); c = [...c, ...L.filter(x => !isV(x) && /[a-z]/.test(x)), ...L.filter(x => !isV(x))]; v = [...v, ...L.filter(isV)]; }       // بلا بذرة: حروف المجال تُرجّح التوليد الصوتي
    if (has) {
      if (st.seedMode === "strict") { c = sc.length ? sc : base; v = sv.length ? sv : W_VOWELS; }
      else { c = [...sc, ...sc, ...sc, ...base]; v = [...sv, ...sv, ...W_VOWELS]; }
    }
    const lp = letterPools(c, v, st); c = lp.c; v = lp.v;
    return { c, v, has, sc };
  }
  function resolveLen(pattern, st) {
    if (st.length !== "any") return parseInt(st.length, 10);
    if (pattern === "sharp") return rnd([3, 4, 4]);
    if (pattern === "balanced") return 5;
    if (pattern === "vowelStart") return rnd([4, 5, 5]);
    return rnd([4, 5, 5, 6]);
  }
  function template(len, pattern, ending, start) {
    let t = [];
    if (len === 3) t = pattern === "vowelStart" ? ["V", "C", "C"] : ending === "vowel" ? ["C", "V", "V"] : ["C", "V", "C"];
    else if (len === 4) t = pattern === "sharp" ? ["C", "V", "C", "C"] : pattern === "vowelStart" ? ["V", "C", "V", "C"] : ending === "vowel" ? ["C", "V", "C", "V"] : ["C", "V", "C", "C"];
    else if (len === 5) t = pattern === "vowelStart" ? rnd([["V", "C", "C", "V", "C"], ["V", "C", "V", "C", "C"]]) : pattern === "smooth" ? (ending === "vowel" ? ["C", "V", "C", "V", "V"] : ["C", "V", "C", "V", "C"]) : ["C", "V", "C", "V", "C"];
    else t = pattern === "vowelStart" ? ["V", "C", "V", "C", "V", "C"] : ending === "vowel" ? ["C", "V", "C", "V", "C", "V"] : rnd([["C", "V", "C", "C", "V", "C"], ["C", "V", "C", "V", "C", "C"]]);
    if (ending === "consonant" && t[t.length - 1] === "V") { t[t.length - 1] = "C"; if (len >= 4 && t[len - 2] === "C" && t[len - 3] === "C") t[len - 2] = "V"; }
    else if (ending === "vowel" && t[t.length - 1] === "C") { t[t.length - 1] = "V"; if (t[len - 2] === "V") t[len - 2] = "C"; }
    if (start) { t[0] = isV(start) ? "V" : "C"; if (t[0] === "V" && t[1] === "V") t[1] = "C"; }
    return t;
  }
  function valid(word, st) {
    const w = word.toLowerCase();
    if (/(.)\1\1/.test(w) || w[0] === w[1] || w[w.length - 1] === w[w.length - 2]) return false;
    for (let i = 0; i < w.length - 1; i++) if (FORBID.includes(w[i] + w[i + 1])) return false;
    if (st.antiCliche) for (const sf of CLICHE) if (w.endsWith(sf) && w.length > sf.length + 1) return false;
    if (st.quality && !goodShape(w, st)) return false;
    return /[aeiou]/.test(w) && /[^aeiou]/.test(w);
  }
  /* فلتر الجودة: يستبعد الأشكال الثقيلة أو المتكرِّرة: بداية بعلّة (إلا بنمط «معماري» أو حرف بداية علّة)، ثلاثة سواكن متتالية،
     مقطع من حرفين يتكرّر (Mamam, Karvav)، ونهايات عنيفة (rk, lf, kt, sk, lk, ...). */
  const SOFT_END = ["st", "nt", "nd", "rn", "rt", "lt", "rs", "ns", "ls", "rm", "lm", "nk", "ld", "rd", "sm"];
  function goodShape(w, st) {
    const vs = /[aeiou]/, startsV = vs.test(w[0]), wantV = st.pattern === "vowelStart" || vs.test(String(st.startLetter || "").toLowerCase().slice(0, 1));
    if (startsV && !wantV) return false;
    if (/[^aeiou]{3}/.test(w)) return false;
    if (/(..).*\1/.test(w)) return false;
    const e = w.slice(-2); if (!vs.test(e[1]) && !vs.test(e[0]) && !SOFT_END.includes(e)) return false;
    return true;
  }
  /* تركيب جذع المجال + لاحقة (مع حذف حرف علّة مكرَّر عند الوصل)؛ يحترم الطول وحرف البداية والنهاية، وإلا null فيعود one() للتوليد الصوتي */
  function fieldWord(st, D) {
    const start = String(st.startLetter || "").toLowerCase().replace(/[^a-z]/g, ""), target = st.length === "any" ? 0 : parseInt(st.length, 10);
    for (let i = 0; i < 30; i++) {
      const r = rnd(D.roots); let t = rnd(D.tails); if (isV(t.slice(-1)) && (st.ending === "consonant" || (st.ending === "any" && Math.random() < .5))) t += rnd(["n", "r", "l", "s", "m", "k", "t", "v"]); let w = (isV(r.slice(-1)) && isV(t[0])) ? r.slice(0, -1) + t : r + t;
      if (!isV(r.slice(-1)) && !isV(t[0]) && !MED_CL.includes(r.slice(-1) + t[0])) continue;      // تقاطع ساكنين غير منطوق
      if (/(.{2,3})\1/.test(w)) continue;      // لا مقطع مكرَّر (mimmim)
      if (target ? w.length !== target : (w.length < 4 || w.length > 7)) continue;
      if (start && w[0] !== start) continue;
      const lastV = isV(w.slice(-1)); if ((st.ending === "consonant" && lastV) || (st.ending === "vowel" && !lastV)) continue;
      if (!fits(w, st)) continue;
      return { name: cap(w), pattern: patOf(w) };
    }
    return null;
  }
  function one(st) {
    const D = effDom(st);
    if (D && !(parseSeed(st).has && st.seedMode === "strict") && Math.random() < .7) { const f = fieldWord(st, D); if (f) return f; }
    const pattern = st.pattern === "mixed" ? rnd(["sharp", "balanced", "vowelStart", "smooth"]) : st.pattern;
    const P = pools(pattern, st), len = resolveLen(pattern, st), start = String(st.startLetter || "").toLowerCase().replace(/[^a-z]/g, "");
    const tpl = template(len, pattern, st.ending, start), ch = new Array(len);
    let i = 0;
    while (i < len) {
      if (i === 0 && start) { ch[i++] = start; continue; }
      if (tpl[i] === "C" && tpl[i + 1] === "C") {
        let cl = (i + 1 === len - 1) ? END_CL : MED_CL;
        if (pattern === "smooth") { const sf = cl.filter(x => SOFT_C.includes(x[0]) && SOFT_C.includes(x[1])); if (sf.length) cl = sf; }
        if (P.has && st.seedMode === "strict") { const sf = cl.filter(x => P.sc.includes(x[0]) && P.sc.includes(x[1])); if (sf.length) cl = sf; }
        const cf = cl.filter(x => clusterOk(x, st)); if (cf.length) cl = cf;
        const x = rnd(cl); ch[i] = x[0]; ch[i + 1] = x[1]; i += 2; continue;
      }
      ch[i] = tpl[i] === "V" ? rnd(P.v) : rnd(P.c); i++;
    }
    return { name: cap(ch.join("")), pattern };
  }
  function batch(count, st) {
    const seen = new Set(), out = []; let n = 0;
    while (out.length < count && n < 1400) { n++; const it = one(st); if (!seen.has(it.name) && fits(it.name, st) && valid(it.name, st)) { seen.add(it.name); out.push(it); } }
    while (out.length < count && n < 1700) { n++; const it = one(st); if (!seen.has(it.name) && fits(it.name, st)) { seen.add(it.name); out.push(it); } }      // احتياط حين تضيق القيود (بذور صارمة)
    return out;
  }

  /* ───────── 3) تخزين وأدوات ───────── */
  function loadFavs() { try { const a = JSON.parse(localStorage.getItem(K_FAV) || "[]"); return Array.isArray(a) ? a.filter(x => /^[A-Za-z]{2,12}$/.test(x)) : []; } catch (e) { return []; } }
  function saveFavs() { try { localStorage.setItem(K_FAV, JSON.stringify(S.favs)); } catch (e) { } try { if (typeof PrivSync !== "undefined" && PrivSync.push) PrivSync.push(); } catch (e) { } }
  function copy(text, msg) {
    const ok = () => toast(msg), bad = () => toast(tr("تعذّر النسخ — انسخ يدوياً"));
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(ok, () => legacy()); } catch (e) { }
    legacy();
    function legacy() { const ta = document.createElement("textarea"); ta.value = text; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.focus(); ta.select(); let r = false; try { r = document.execCommand("copy"); } catch (e) { } ta.remove(); r ? ok() : bad(); }
  }
  function speak(name) {
    if (!("speechSynthesis" in window)) return toast(tr("المتصفح لا يدعم النطق الصوتي"));
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(name); u.lang = "en-US"; u.rate = .92; u.pitch = 1; speechSynthesis.speak(u); } catch (e) { toast(tr("تعذّر تشغيل الصوت")); }
  }
  const quoted = (lead, name) => tr(lead) + " «" + name + "»";

  /* ───────── 4) الواجهة ───────── */
  const IC = {
    shuf: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>', spk: '<path d="M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13"/>',
    cp: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>', hrt: '<path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>', srch: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>', dl: '<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>'
  };
  const ico = (k, fill) => `<svg class="nh-i" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="${fill ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;
  const H = (ar, en, tag) => `<${tag || "h3"} class="nh-h"><span>${ar}</span><small lang="en" dir="ltr">${en}</small></${tag || "h3"}>`;

  function css() {
    if ($("nh-css")) return; const s = document.createElement("style"); s.id = "nh-css";
    s.textContent = `#nh-app{display:grid;gap:1rem;max-width:1200px;grid-template-columns:minmax(0,1fr)}#nh-app>*{min-width:0}
.nh-box{padding:1rem;border-radius:16px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);background:color-mix(in srgb,currentColor 5%,transparent)}
.nh-h{display:flex;flex-wrap:wrap;align-items:baseline;gap:.35rem .6rem;margin:0 0 .7rem;font-size:1.05rem}.nh-h small{font-size:.74rem;font-weight:600;opacity:.65;letter-spacing:.02em}
.nh-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.7rem}.nh-top .nh-h{margin:0}
.nh-fld{display:grid;gap:.4rem;margin-bottom:.95rem}.nh-fld>label,.nh-fld>.nh-l{display:flex;flex-wrap:wrap;align-items:baseline;gap:.15rem .5rem;font-weight:700;font-size:.85rem}.nh-fld>label small,.nh-fld>.nh-l small{font-size:.7rem;font-weight:600;opacity:.6}
.nh-fld select,.nh-fld input[type=text]{width:100%;min-height:44px;box-sizing:border-box}.nh-fld input[type=text]{direction:ltr;text-align:start}
.nh-seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;border:1px solid color-mix(in srgb,currentColor 24%,transparent);border-radius:12px;overflow:hidden}
.nh-seg button{min-height:44px;padding:.4rem .5rem;border:0;background:transparent;color:inherit;font:inherit;font-size:.85rem;font-weight:700;cursor:pointer}.nh-seg button+button{border-inline-start:1px solid color-mix(in srgb,currentColor 18%,transparent)}
.nh-seg button.on{background:rgba(var(--g-mint-rgb,226,254,23),.28);color:inherit;box-shadow:inset 0 -3px 0 var(--g-mint,var(--ac,#e2fe17))}
.nh-row{display:flex;flex-wrap:wrap;gap:.6rem;align-items:center}.nh-row.sp{justify-content:space-between}
.nh-rad{display:flex;flex-wrap:wrap;gap:.4rem 1rem;font-size:.85rem}.nh-rad label{display:inline-flex;align-items:center;gap:.4rem;min-height:36px;cursor:pointer;white-space:nowrap}.nh-rad input{width:auto;min-height:0;flex:none;margin:0}
.nh-note{display:flex;align-items:center;justify-content:space-between;gap:.8rem;padding:.8rem;border-radius:12px;border:1px solid rgba(var(--g-mint-rgb,226,254,23),.4);background:rgba(var(--g-mint-rgb,226,254,23),.1);margin-bottom:.95rem}.nh-note b{display:block;font-size:.85rem}.nh-note small{display:block;opacity:.75;font-size:.75rem;margin-top:.15rem;direction:ltr;text-align:start}
.nh-note .sw{flex:none}
.nh-cta{width:100%;min-height:48px}#nh-app button.small{min-height:44px}
.nh-grid{display:grid;gap:.8rem;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))}
.nh-c{display:grid;gap:.7rem;padding:.9rem;border-radius:16px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);background:color-mix(in srgb,currentColor 4%,transparent);cursor:pointer;transition:transform .15s,border-color .15s}
.nh-c:hover,.nh-c:focus-visible{transform:translateY(-2px);border-color:var(--g-mint,var(--ac,#e2fe17));outline:0}.nh-c.on{border-color:var(--g-mint,var(--ac,#e2fe17));box-shadow:0 0 0 2px rgba(var(--g-mint-rgb,226,254,23),.3)}
.nh-c-t{display:flex;align-items:center;justify-content:space-between;gap:.5rem}.nh-c-n{display:flex;align-items:center;gap:.6rem;min-width:0}
.nh-ini{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-weight:800;font-size:1.1rem;background:color-mix(in srgb,currentColor 10%,transparent)}
.nh-nm{font-size:1.3rem;font-weight:800;line-height:1.1;direction:ltr;unicode-bidi:isolate;overflow:hidden;text-overflow:ellipsis}.nh-meta{display:flex;flex-wrap:wrap;gap:.3rem .5rem;font-size:.75rem;opacity:.8;align-items:center;margin-top:.25rem}
.nh-tag{padding:.05rem .45rem;border-radius:8px;background:rgba(var(--g-mint-rgb,226,254,23),.18);font-weight:700}
.nh-acts{display:flex;gap:.1rem;flex:none}.nh-ib{width:44px;height:44px;display:grid;place-items:center;border:0;border-radius:12px;background:transparent;color:inherit;cursor:pointer;opacity:.7}.nh-ib:hover,.nh-ib:focus-visible{opacity:1;background:color-mix(in srgb,currentColor 10%,transparent);outline:0}.nh-ib.on{opacity:1;color:var(--green,var(--g-mint,#16a34a))}
.nh-i{width:18px;height:18px}.nh-sub{font-size:.75rem;opacity:.7;direction:ltr;text-align:start;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent);padding-top:.5rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nh-pv{display:grid;gap:1rem}.nh-pvh{display:flex;flex-wrap:wrap;align-items:center;gap:.9rem}.nh-big{flex:none;width:64px;height:64px;border-radius:18px;display:grid;place-items:center;font-weight:800;font-size:1.9rem;background:color-mix(in srgb,currentColor 12%,transparent)}
.nh-bn{font-size:2rem;font-weight:800;line-height:1;direction:ltr;unicode-bidi:isolate}.nh-code{font-family:ui-monospace,monospace;font-size:.75rem;padding:.15rem .5rem;border-radius:8px;background:color-mix(in srgb,currentColor 10%,transparent);direction:ltr;display:inline-block}
.nh-tiles{display:grid;gap:.5rem;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr))}.nh-tile{display:flex;align-items:center;gap:.5rem;padding:.65rem;border-radius:12px;border:1px solid color-mix(in srgb,currentColor 14%,transparent);font-weight:700;font-size:.85rem;direction:ltr;min-width:0;background:color-mix(in srgb,currentColor 4%,transparent)}
.nh-tile i{flex:none;width:8px;height:8px;border-radius:50%;background:var(--green,var(--g-mint,#16a34a))}button.nh-tile{font:inherit;font-weight:700;color:inherit;cursor:pointer;justify-content:space-between;min-height:44px;text-align:start}
.nh-sec{font-size:.72rem;font-weight:800;opacity:.65;text-transform:uppercase;letter-spacing:.06em;margin:0 0 .5rem;display:flex;flex-wrap:wrap;gap:.1rem .5rem;align-items:baseline}.nh-sec small{font-weight:600}
.nh-fav{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.5rem .6rem;border-radius:12px;border:1px solid color-mix(in srgb,currentColor 14%,transparent);margin-bottom:.45rem;background:color-mix(in srgb,currentColor 4%,transparent)}
.nh-fav .o{display:flex;align-items:center;gap:.6rem;min-width:0;flex:1;cursor:pointer;background:none;border:0;color:inherit;font:inherit;text-align:start;min-height:44px}.nh-fav .o b{direction:ltr;unicode-bidi:isolate}.nh-fav .o small{font-family:ui-monospace,monospace;opacity:.6;direction:ltr}
.nh-ds{font-size:.68rem;font-weight:800;margin-inline-start:auto;white-space:nowrap}.nh-ds[data-st=free]{color:var(--green,#15803d)}.nh-ds[data-st=taken]{color:var(--red,#dc2626)}.nh-ds[data-st=err],.nh-ds[data-st=wait]{opacity:.65}.nh-dsr{display:flex;align-items:center;gap:.5rem;font-size:.75rem;font-weight:700;opacity:.9;direction:ltr}.nh-dsr .nh-ds{margin-inline-start:auto}.nh-c:has(.nh-ds[data-st=taken]){opacity:.62}
.nh-empty{text-align:center;padding:1.5rem 1rem;opacity:.7;font-size:.9rem}
@media(min-width:980px){#nh-app{grid-template-columns:minmax(300px,370px) minmax(0,1fr);align-items:start}#nh-app>.nh-top,#nh-app>.nh-wide{grid-column:1/-1}}
@media(prefers-reduced-motion:reduce){.nh-c{transition:none}.nh-c:hover{transform:none}}`;
    document.head.appendChild(s);
  }

  function shell() {
    return `<div class="nh-box nh-top">${H("مولّد أسماء العلامات التجارية", "Brand Name Generator", "h2")}
<div class="hint" style="margin:0;max-width:62ch">اخترع أسماء علامات تجارية جديدة سهلة النطق وغير مبتذلة. الأسماء المولَّدة تبقى بالحروف اللاتينية، وتعمل الإضافة داخل متصفحك بلا اتصال ولا مفاتيح.</div>
<button class="small gray" type="button" data-a="fav-open" id="nh-favbtn">${ico("hrt", 1)} <span>القائمة المختصرة</span> <b id="nh-favn">0</b></button></div>
<aside class="nh-box" id="nh-side">${H("التحكّم الصوتي", "Phonetic Controls")}
<div class="nh-fld"><label for="nh-desc">صف مشروعك بكلمات <small lang="en" dir="ltr">Describe Your Project</small></label>
<div class="nh-row" style="flex-wrap:nowrap"><input type="text" id="nh-desc" data-k="desc" placeholder="مثال: متجر عسل طبيعي" autocomplete="off" maxlength="120" style="direction:rtl;flex:1;min-width:0"><button class="small" type="button" data-a="detect">تحديد المجال</button></div>
<div class="hint" style="margin:0">بالعربية أو الفرنسية أو الإنجليزية، فيُختار المجال المناسب لك تلقائياً.</div><div id="nh-det" aria-live="polite"></div></div>
<div class="nh-fld"><label for="nh-field">مجال العلامة <small lang="en" dir="ltr">Brand Field</small></label>
<select id="nh-field" data-k="field"><option value="any">كل المجالات (عام)</option>${DOMS.map(d => `<option value="${d.id}">${esc(d.ar)}</option>`).join("")}</select></div>
<div class="nh-fld"><label for="nh-words">كلمات من مشروعك <small lang="en" dir="ltr">Your Own Words</small></label>
<input type="text" id="nh-words" data-k="words" placeholder="honey, bee, olive" autocomplete="off" spellcheck="false" maxlength="80">
<div class="hint" style="margin:0">اختياري، بأحرف لاتينية: تُشتق منها جذوع تدخل في الأسماء.</div></div>
<div class="nh-fld"><label for="nh-pat">النمط البنيوي <small lang="en" dir="ltr">Structural Pattern</small></label>
<select id="nh-pat" data-k="pattern"><option value="mixed">كل الأنماط (مختلط)</option><option value="sharp">حاد وقصير (مثل Vesk, Kelm, Olt)</option><option value="balanced">متوازن ينتهي بحرف ساكن (مثل Sovem, Noliv)</option><option value="vowelStart">معماري يبدأ بحرف علّة (مثل Obrek, Oriv)</option><option value="smooth">ناعم وبسيط (حروف l, m, n, r, s, v)</option></select></div>
<div class="nh-fld"><span class="nh-l">الطول <small lang="en" dir="ltr">Length</small></span><div class="nh-seg" role="group" aria-label="الطول" data-g="length"><button type="button" data-v="3">3</button><button type="button" data-v="4">4</button><button type="button" data-v="5">5</button><button type="button" data-v="6">6</button><button type="button" data-v="any">أي طول</button></div></div>
<div class="nh-fld"><span class="nh-l">نهاية الاسم <small lang="en" dir="ltr">Ending Preference</small></span><div class="nh-seg" role="group" aria-label="نهاية الاسم" data-g="ending"><button type="button" data-v="consonant">حرف ساكن</button><button type="button" data-v="vowel">حرف علّة</button><button type="button" data-v="any">أي نهاية</button></div></div>
<div class="nh-fld"><div class="nh-row sp"><label for="nh-seed">كلمات أو حروف البذرة <small lang="en" dir="ltr">Seed Words / Letters</small></label><button class="small gray" type="button" data-a="preset">ملء مسبق</button></div>
<input type="text" id="nh-seed" data-k="seedText" placeholder="${esc(PRESET)}" autocomplete="off" spellcheck="false" maxlength="120">
<div class="nh-rad"><label><input type="radio" name="nh-sm" value="blend" data-k="seedMode"> <span>مزج مع المخزون الصوتي</span></label><label><input type="radio" name="nh-sm" value="strict" data-k="seedMode"> <span>البذرة فقط</span></label></div></div>
<div class="nh-fld"><label for="nh-letters">الحروف المحددة <small lang="en" dir="ltr">Specific Letters</small></label>
<input type="text" id="nh-letters" data-k="letters" placeholder="k, v, a" autocomplete="off" spellcheck="false" maxlength="26">
<div class="nh-seg" role="group" aria-label="الحروف المحددة" data-g="letterMode"><button type="button" data-v="has">تحتويها</button><button type="button" data-v="only">منها فقط</button><button type="button" data-v="avoid">تتجنّبها</button></div>
<div class="hint" style="margin:0">اختياري، بأحرف لاتينية: يلتزم كل اسم بهذا القيد.</div></div>
<div class="nh-fld"><div class="nh-row sp"><div><label for="nh-st" style="display:flex;flex-wrap:wrap;gap:.15rem .5rem">حرف البداية <small lang="en" dir="ltr">Starting Letter</small></label><div class="hint" style="margin:0">اختياري: حرف واحد</div></div><input type="text" id="nh-st" data-k="startLetter" maxlength="1" placeholder="V" autocomplete="off" style="width:84px;text-align:center;text-transform:uppercase"></div></div>
<div class="nh-note"><div><b>مرشّح الأسماء المبتذلة <span lang="en" dir="ltr" style="font-weight:600;opacity:.65;font-size:.72rem">Anti-Cliché Filter</span></b><small>-ify -ly -io -ix -ora -tra -hub -ai -oo</small></div><label class="sw" aria-label="مرشّح الأسماء المبتذلة"><input type="checkbox" id="nh-ac" data-k="antiCliche"><i></i></label></div>
<div class="nh-note"><div><b>فلتر الجودة <span lang="en" dir="ltr" style="font-weight:600;opacity:.65;font-size:.72rem">Quality Filter</span></b><small>يستبعد الأسماء الثقيلة: بداية بعلّة، ثلاثة سواكن متتالية، مقطع مكرَّر، نهايات عنيفة.</small></div><label class="sw" aria-label="فلتر الجودة"><input type="checkbox" id="nh-q" data-k="quality"><i></i></label></div>
<div class="nh-row"><button class="small nh-cta" type="button" data-a="gen" style="flex:1">${ico("shuf")} <span>توليد 16 اسماً جديداً</span></button><button class="small gray" type="button" data-a="reset">إعادة ضبط</button></div></aside>
<section id="nh-main" style="display:grid;gap:1rem;min-width:0"><div class="nh-box"><div class="nh-row sp">${H("أسماء العلامات المقترحة", "Invented Brand Candidates")}<span class="nh-row" style="gap:.5rem"><button class="small gray" type="button" data-a="dnsall">${ico("srch")} <span>فحص نطاق .com للدفعة</span></button><button class="small" type="button" data-a="gen">${ico("shuf")} <span>إعادة توليد الدفعة</span></button></span></div>
<div class="hint" style="margin:0 0 .7rem">اضغط أي بطاقة لعرض معاينة المنصّة الأم أسفل النتائج.</div><div class="nh-grid" id="nh-grid" role="list"></div></div>
<div id="nh-pv"></div></section>
<div class="nh-box nh-wide hidden" id="nh-favs"></div>`;
  }

  function syncControls() {
    const r = $("nh-app"); if (!r) return;
    r.querySelectorAll("[data-g]").forEach(g => g.querySelectorAll("button").forEach(b => { const on = b.dataset.v === S[g.dataset.g]; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }));
    const p = $("nh-pat"); if (p) p.value = S.pattern; const fl = $("nh-field"); if (fl) fl.value = S.field; const ds = $("nh-desc"); if (ds && ds.value !== S.desc) ds.value = S.desc; const wd = $("nh-words"); if (wd && wd.value !== S.words) wd.value = S.words;
    const sd = $("nh-seed"); if (sd && sd.value !== S.seedText) sd.value = S.seedText;
    const st = $("nh-st"); if (st && st.value !== S.startLetter) st.value = S.startLetter; const lt = $("nh-letters"); if (lt && lt.value !== S.letters) lt.value = S.letters;
    const ac = $("nh-ac"); if (ac) ac.checked = S.antiCliche; const qf = $("nh-q"); if (qf) qf.checked = S.quality;
    r.querySelectorAll('input[name="nh-sm"]').forEach(x => { x.checked = x.value === S.seedMode; });
  }
  function cardHtml(it, i) {
    const { name, pattern } = it, f = S.favs.includes(name);
    return `<div class="nh-c${S.active && S.active.name === name ? " on" : ""}" role="listitem" tabindex="0" data-a="open" data-n="${esc(name)}" data-p="${esc(pattern)}" style="animation-delay:${i * 18}ms">
<div class="nh-c-t"><div class="nh-c-n"><div class="nh-ini" lang="en">${esc(name[0])}</div><div style="min-width:0"><div class="nh-nm" lang="en">${esc(name)}</div><div class="nh-meta"><span>${name.length} <span>أحرف</span></span><span class="nh-tag">${esc(PAT_AR[pattern] || "صوتي")}</span></div></div></div>
<div class="nh-acts"><button class="nh-ib" type="button" data-a="speak" data-n="${esc(name)}" aria-label="اختبار النطق" title="اختبار النطق">${ico("spk")}</button><button class="nh-ib" type="button" data-a="copy" data-n="${esc(name)}" aria-label="نسخ الاسم" title="نسخ الاسم">${ico("cp")}</button><button class="nh-ib${f ? " on" : ""}" type="button" data-a="fav" data-n="${esc(name)}" aria-pressed="${f}" aria-label="حفظ في القائمة المختصرة" title="حفظ في القائمة المختصرة">${ico("hrt", f)}</button></div></div>
<div class="nh-sub" lang="en">${subsOf().slice(0, 3).map(x => esc(name) + " " + esc(x)).join(" · ")}</div>
<div class="nh-dsr" lang="en" dir="ltr"><span>${esc(name.toLowerCase())}.com</span><small class="nh-ds" data-ds="${esc(name.toLowerCase())}.com"${DNS[name.toLowerCase() + ".com"] ? ` data-st="${DNS[name.toLowerCase() + ".com"]}">${esc(tr(DS_TXT[DNS[name.toLowerCase() + ".com"]]))}` : ">"}</small></div></div>`;
  }
  const subsOf = () => { const D = domOf(S); return D ? D.subs : SUBS; };
  function renderResults() {
    const g = $("nh-grid"); if (!g) return; const L = letterSet(S).length > 0;
    if (L && !S.items.length) { g.innerHTML = `<div class="nh-empty" style="grid-column:1/-1"><b>لا أسماء بهذه الحروف</b><br><span>خفّف القيد أو غيّر الطول أو حرف البداية.</span></div>`; return; }
    g.innerHTML = S.items.map(cardHtml).join("") + (L && S.items.length < 16 ? `<div class="hint" style="grid-column:1/-1;margin:0"><span>وُلِّد</span> <b>${S.items.length}</b> <span>اسماً فقط ضمن قيد الحروف.</span></div>` : "");
  }
  function renderPreview() {
    const box = $("nh-pv"); if (!box) return; const a = S.active;
    if (!a) { box.innerHTML = ""; return; }
    const { name, pattern } = a, low = name.toLowerCase(), f = S.favs.includes(name);
    box.innerHTML = `<div class="nh-box nh-pv" id="nh-pvbox">
<div class="nh-row sp">${H("معاينة المنصّة الأم", "Parent Platform Live Preview")}<button class="nh-ib" type="button" data-a="close" aria-label="إغلاق المعاينة" title="إغلاق">${ico("x")}</button></div>
<div class="nh-pvh"><div class="nh-big" lang="en">${esc(name[0])}</div><div><div class="nh-row" style="gap:.6rem"><div class="nh-bn" lang="en">${esc(name)}</div><span class="nh-code">${esc(breakdown(name))}</span></div>
<div class="nh-row" style="margin-top:.5rem"><button class="small gray" type="button" data-a="speak" data-n="${esc(name)}">${ico("spk")} <span>اختبار الراديو</span></button><span class="nh-tag">${esc(PAT_AR[pattern] || "صوتي")}</span>${domOf(S) ? `<span class="nh-tag">${esc(domOf(S).ar)}</span>` : ""}</div></div></div>
<div><div class="nh-sec"><span>منظومة العلامة</span><small lang="en" dir="ltr">Branded House Ecosystem</small></div><div class="nh-tiles">${subsOf().map(s => `<div class="nh-tile" lang="en"><i></i><span>${esc(name)} ${esc(s)}</span></div>`).join("")}</div></div>
<div><div class="nh-sec"><span>تركيبات النطاق</span><small lang="en" dir="ltr">Domain Combinations</small></div><div class="nh-tiles">${EXTS.map(x => `<button class="nh-tile" type="button" data-a="copy" data-n="${esc(low + x)}" lang="en" aria-label="${esc(low + x)}"><span>${esc(low + x)}</span><small class="nh-ds" data-ds="${esc(low + x)}"${DNS[low + x] ? ` data-st="${DNS[low + x]}">${esc(tr(DS_TXT[DNS[low + x]]))}` : ">"}</small>${ico("cp")}</button>`).join("")}</div>
<div class="nh-row" style="margin-top:.6rem"><button class="small gray" type="button" data-a="dnsp">${ico("srch")} <span>فحص توفر النطاقات</span></button><span class="hint" style="margin:0;flex:1;min-width:12rem">نتيجة إرشادية من سجلّ الأسماء العام، وليست حجزاً: أكّد التوفر عند مسجِّل النطاقات وافحص العلامات التجارية قبل الاعتماد.</span></div></div>
<div class="nh-row"><button class="small" type="button" data-a="copy" data-n="${esc(name)}" style="flex:1">${ico("cp")} <span>نسخ الاسم</span></button><button class="small gray" type="button" data-a="fav" data-n="${esc(name)}" aria-pressed="${f}">${ico("hrt", f)} <span>${f ? "محفوظ" : "حفظ"}</span></button></div></div>`;
  }
  function renderFavs() {
    const n = $("nh-favn"); if (n) n.textContent = S.favs.length;
    const box = $("nh-favs"); if (!box) return; box.classList.toggle("hidden", !S.fav); if (!S.fav) return;
    box.innerHTML = `<div class="nh-row sp">${H("القائمة المختصرة", "Saved Shortlist")}<button class="nh-ib" type="button" data-a="fav-close" aria-label="إغلاق القائمة" title="إغلاق">${ico("x")}</button></div>
<div class="hint" style="margin:0 0 .7rem">قارن أفضل المرشّحين وانسخهم أو صدّرهم.</div>
${S.favs.length ? S.favs.map(n => `<div class="nh-fav"><button class="o" type="button" data-a="open" data-n="${esc(n)}" data-p="balanced"><span class="nh-ini" lang="en" style="width:34px;height:34px;font-size:.95rem">${esc(n[0])}</span><span><b lang="en">${esc(n)}</b><br><small>${esc(breakdown(n))}</small></span></button>
<span class="nh-acts"><button class="nh-ib" type="button" data-a="speak" data-n="${esc(n)}" aria-label="اختبار النطق" title="اختبار النطق">${ico("spk")}</button><button class="nh-ib" type="button" data-a="copy" data-n="${esc(n)}" aria-label="نسخ الاسم" title="نسخ الاسم">${ico("cp")}</button><button class="nh-ib" type="button" data-a="fav" data-n="${esc(n)}" aria-label="إزالة من القائمة" title="إزالة">${ico("x")}</button></span></div>`).join("")
        : `<div class="nh-empty"><b>قائمتك المختصرة فارغة</b><br>اضغط رمز القلب على أي بطاقة اسم لحفظه هنا.</div>`}
<div class="nh-row" style="margin-top:.7rem"><button class="small" type="button" data-a="copyall">${ico("cp")} <span>نسخ الكل</span></button><button class="small gray" type="button" data-a="export">${ico("dl")} <span>تصدير .txt</span></button><button class="small warn" type="button" data-a="clear">مسح القائمة</button></div>`;
  }

  /* ───────── 5) الأحداث ───────── */
  function renderDet(id, alts) {
    const b = $("nh-det"); if (!b) return; if (id === null) { b.innerHTML = ""; return; }
    if (!id) { b.innerHTML = `<div class="hint" style="margin:.3rem 0 0"><span>لم أتعرّف على المجال — اختره من القائمة أو أضف كلمات من مشروعك.</span></div>`; return; }
    b.innerHTML = `<div class="nh-row" style="margin-top:.4rem;gap:.35rem"><span class="hint" style="margin:0">تم تحديد المجال:</span><b class="nh-tag">${esc(DOM[id].ar)}</b></div>` + ((alts && alts.length) ? `<div class="nh-row" style="margin-top:.35rem;gap:.35rem"><span class="hint" style="margin:0">قد يناسبك أيضاً:</span>${alts.map(x => `<button class="small gray" type="button" data-a="pickdom" data-v="${esc(x)}">${esc(DOM[x].ar)}</button>`).join("")}</div>` : "");
  }
  function detect() {
    const txt = String(S.desc || "").trim(); if (!txt) return toast(tr("اكتب وصفاً لمشروعك أولاً"));
    const r = detectField(txt); renderDet(r.id || "", r.alts); if (!r.id) return;
    S.field = r.id; S.active = null; syncControls(); renderPreview(); generate();
  }
  const gkey = () => S.letters + "|" + S.letterMode + "|" + S.words;
  /* فحص النطاقات: استعلام DNS عام من المتصفح (NS). NXDOMAIN = غير مسجَّل غالباً؛ أي رد آخر ناجح = موجود؛ الخطأ = تعذّر الفحص.
     نتيجة إرشادية فقط: نطاق مسجَّل بلا خوادم أسماء يظهر «متاح» خطأً، فيجب تأكيد التوفر عند المسجِّل. */
  const DNS = {};
  async function dnsState(host) {
    if (DNS[host]) return DNS[host];
    let st = "err";
    try {
      const ac = typeof AbortController !== "undefined" ? new AbortController() : null, tm = ac ? setTimeout(() => ac.abort(), 7000) : 0;
      const r = await fetch("https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(host) + "&type=NS", { headers: { accept: "application/dns-json" }, signal: ac ? ac.signal : undefined });
      if (tm) clearTimeout(tm);
      const j = await r.json(); st = j.Status === 3 ? "free" : j.Status === 0 ? "taken" : "err";
    } catch (e) { st = "err"; }
    if (st !== "err") DNS[host] = st; return st;
  }
  const DS_TXT = { free: "يبدو متاحاً", taken: "مسجَّل", err: "تعذّر الفحص", wait: "جارٍ الفحص" };
  function paintDs(host, st) {
    document.querySelectorAll('#nh-app [data-ds="' + host + '"]').forEach(el => { el.dataset.st = st; el.textContent = tr(DS_TXT[st] || ""); });
  }
  async function checkPreview() {
    if (!S.active) return; const low = S.active.name.toLowerCase(), hs = EXTS.map(x => low + x);
    hs.forEach(h => paintDs(h, "wait")); const b = document.querySelector('#nh-pv [data-a="dnsp"]'); if (b) b.disabled = true;
    await Promise.all(hs.map(async h => paintDs(h, await dnsState(h))));
    if (b) b.disabled = false;
  }
  async function checkCards() {
    const items = S.items.slice(); const b = document.querySelector('#nh-main [data-a="dnsall"]'); if (b) b.disabled = true;
    items.forEach(it => paintDs(it.name.toLowerCase() + ".com", "wait"));
    await Promise.all(items.map(async it => { const h = it.name.toLowerCase() + ".com"; paintDs(h, await dnsState(h)); }));
    if (b) b.disabled = false;
  }
  function generate() { S._gk = gkey(); S.items = batch(16, S); renderResults(); }
  function toggleFav(name) {
    const i = S.favs.indexOf(name);
    if (i < 0) { S.favs.unshift(name); toast(quoted("تم حفظ الاسم في القائمة المختصرة", name)); } else { S.favs.splice(i, 1); toast(quoted("أُزيل الاسم من القائمة المختصرة", name)); }
    saveFavs(); renderResults(); renderPreview(); renderFavs();
  }
  function openName(name, pattern) {
    S.active = { name, pattern: PAT_AR[pattern] ? pattern : "balanced" }; renderResults(); renderPreview();
    const el = $("nh-pvbox"); if (el && el.scrollIntoView) { try { el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "nearest" }); } catch (e) { } }
  }
  function exportTxt() {
    if (!S.favs.length) return toast(tr("القائمة المختصرة فارغة"));
    const blob = new Blob(["NAHT — Shortlisted Names\n========================\n\n" + S.favs.join("\n") + "\n"], { type: "text/plain;charset=utf-8" }), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = "naht-shortlist.txt"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast(tr("تم تصدير القائمة"));
  }
  function onClick(e) {
    const seg = e.target.closest("[data-g] button");
    if (seg) { S[seg.parentNode.dataset.g] = seg.dataset.v; syncControls(); return generate(); }
    const el = e.target.closest("[data-a]"); if (!el) return; const a = el.dataset.a, n = el.dataset.n;
    if (el.classList.contains("nh-c") && e.target.closest(".nh-acts")) return;       // أزرار البطاقة الداخلية لها أحداثها
    if (a === "gen") generate();
    else if (a === "reset") { Object.assign(S, DEF()); renderDet(null); syncControls(); generate(); toast(tr("أُعيد ضبط الخيارات")); }
    else if (a === "detect") detect();
    else if (a === "pickdom") { S.field = el.dataset.v; S.active = null; syncControls(); renderPreview(); generate(); renderDet(S.field, []); }
    else if (a === "preset") { S.seedText = PRESET; syncControls(); generate(); toast(tr("تم تطبيق البذور المقترحة")); }
    else if (a === "open") openName(n, el.dataset.p);
    else if (a === "close") { S.active = null; renderResults(); renderPreview(); }
    else if (a === "dnsp") checkPreview();
    else if (a === "dnsall") checkCards();
    else if (a === "speak") speak(n);
    else if (a === "copy") copy(n, quoted("تم نسخ", n));
    else if (a === "fav") toggleFav(n);
    else if (a === "fav-open") { S.fav = !S.fav; renderFavs(); if (S.fav) { const b = $("nh-favs"); if (b && b.scrollIntoView) { try { b.scrollIntoView({ block: "nearest" }); } catch (x) { } } } }
    else if (a === "fav-close") { S.fav = false; renderFavs(); }
    else if (a === "copyall") { if (!S.favs.length) toast(tr("القائمة المختصرة فارغة")); else copy(S.favs.join("\n"), tr("تم نسخ كل الأسماء")); }
    else if (a === "export") exportTxt();
    else if (a === "clear") { if (!S.favs.length) return; if (!confirm(tr("مسح كل الأسماء من القائمة المختصرة؟"))) return; S.favs = []; saveFavs(); renderResults(); renderPreview(); renderFavs(); toast(tr("تم مسح القائمة")); }
  }
  function onChange(e) {
    const t = e.target, k = t.dataset && t.dataset.k; if (!k) return;
    if (k === "antiCliche") S.antiCliche = t.checked; else if (k === "quality") S.quality = t.checked; else if (k === "pattern") S.pattern = t.value; else if (k === "field") { S.field = t.value; S.active = null; renderPreview(); renderDet(null); } else if (k === "words" || k === "letters") { S[k] = t.value; if (gkey() === S._gk) return; } else if (k === "seedMode") { S.seedMode = t.value; if (!S.seedText.trim()) return; } else return;
    generate();
  }
  function onInput(e) {
    const t = e.target, k = t.dataset && t.dataset.k;
    if (k === "seedText") S.seedText = t.value; else if (k === "desc") S.desc = t.value; else if (k === "words" || k === "letters") { S[k] = t.value; clearTimeout(S._t); S._t = setTimeout(() => { if (gkey() !== S._gk) generate(); }, 450); }       // يولّد بعد التوقف عن الكتابة فلا يضيع النقر على بطاقة
    else if (k === "startLetter") { S.startLetter = t.value.replace(/[^a-zA-Z]/g, "").slice(0, 1); t.value = S.startLetter; }
  }
  function onKey(e) {
    const k = String(e.key || "");
    if ((k === "Enter" || k === " ") && e.target.classList && e.target.classList.contains("nh-c")) { e.preventDefault(); openName(e.target.dataset.n, e.target.dataset.p); }
    else if (k === "Enter" && e.target.id === "nh-desc") { e.preventDefault(); detect(); }
    else if (k === "Enter" && e.target.id === "nh-letters") { e.preventDefault(); S.letters = e.target.value; generate(); }
    else if (k === "Enter" && e.target.id === "nh-words") { e.preventDefault(); S.words = e.target.value; generate(); }
    else if (k === "Enter" && e.target.id === "nh-seed") { e.preventDefault(); generate(); }
    else if (k === "Escape" && S.active) { S.active = null; renderResults(); renderPreview(); }
  }
  function bind(r) { if (r._b) return; r._b = 1; r.addEventListener("click", onClick); r.addEventListener("change", onChange); r.addEventListener("input", onInput); r.addEventListener("keydown", onKey); }

  function render() {
    css(); const host = $("naht-content"); if (!host) return;
    let r = $("nh-app");
    if (!r) { S.favs = loadFavs(); r = document.createElement("div"); r.id = "nh-app"; r.innerHTML = shell(); host.innerHTML = ""; host.appendChild(r); bind(r); syncControls(); generate(); renderPreview(); renderFavs(); }
    else { S.favs = loadFavs(); renderResults(); renderFavs(); }
  }
  function init() {
    const w = () => { if (typeof Admin === "undefined" || !Admin.tab || Admin._nhWrapped) return; const orig = Admin.tab;
      Admin.tab = function (t, btn) { const r = orig.call(this, t, btn), el = $("tab-naht"); if (el) el.classList.toggle("hidden", t !== "naht"); if (t === "naht") render(); return r; };
      Admin._nhWrapped = true; };
    w(); setTimeout(w, 500); setTimeout(w, 1500);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  return { render, S, _t: { fits, letterSet, DOMS, domOf, detectField, userRoots, effDom, one, batch, valid, breakdown, parseSeed, template } };
})();
if (typeof module !== "undefined" && module.exports) module.exports = AdminNaht;
