// نسخ حرفي لسطرَي hub/index.ts:30-31 (platform/supabase/functions/hub/index.ts) ثم اختبار مدخلات
const BLOCKED_PATH = /^(\.github\/|\.git\/|api\/_data\/|api\/config|CNAME$|scripts\/|platform\/|saas\/|supabase\/|php-edition\/|extension\/)/i;
const okPath = (p) => typeof p === "string" && !p.includes("..") && !p.startsWith("/") && !BLOCKED_PATH.test(p);
const cases = [
  [".github/workflows/x.yml", "ملف داخل .github (يجب أن يُحجب)"],
  [".github", "مدخل شجرة باسم .github نفسه (type=tree)"],
  [".git", "مدخل .git"],
  ["scripts", "مدخل شجرة scripts"],
  ["scripts/x.sh", "ملف داخل scripts"],
  ["platform", "مدخل شجرة platform"],
  ["supabase", "مدخل شجرة supabase"],
  ["CNAME", "ملف CNAME"],
  ["api/config", "ملف api/config"],
  ["api", "مدخل شجرة api (يحوي config و_data)"],
  ["./.github/workflows/x.yml", "بادئة ./"],
  [".GITHUB/workflows/x.yml", "حالة أحرف"],
  [" .github/workflows/x.yml", "مسافة بادئة"],
  ["a/../.github/x", "نقطتان"],
  ["%2e%2egithub", "ترميز (يُفكّ قبل الفحص في hub)"],
  [".github\\workflows\\x.yml", "شرطة عكسية"],
  ["docs//.github/x", "شرطة مزدوجة (ليست في البداية)"],
];
for (const [p, d] of cases) console.log((okPath(p) ? "مسموح  " : "محجوب  ") + JSON.stringify(p).padEnd(34) + d);
