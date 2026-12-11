/* يقسّم نص SQL متعدد العبارات إلى عبارات منفصلة (يحترم الاقتباس '...' و"..." والتعليقات -- و/* *​/). D1.exec() يقسّم بالأسطر فيكسر أي CREATE TABLE متعدد الأسطر،
   لذلك يمرّ كل exec() في الـadapter من هنا. لا يدعم الـTRIGGER (BEGIN…END) — لا يستعمله المشروع (مُتحقَّق بالـgrep). */
export function splitSql(text) {
  const out = []; let cur = "", i = 0; const n = text.length;
  while (i < n) {
    const c = text[i], d = text[i + 1];
    if (c === "-" && d === "-") { while (i < n && text[i] !== "\n") i++; continue; }
    if (c === "/" && d === "*") { i += 2; while (i < n && !(text[i] === "*" && text[i + 1] === "/")) i++; i += 2; continue; }
    if (c === "'" || c === '"' || c === "`") { const q = c; cur += c; i++; while (i < n) { cur += text[i]; if (text[i] === q) { if (text[i + 1] === q) { cur += text[i + 1]; i += 2; continue; } i++; break; } i++; } continue; }
    if (c === ";") { if (cur.trim()) out.push(cur.trim()); cur = ""; i++; continue; }
    cur += c; i++;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
