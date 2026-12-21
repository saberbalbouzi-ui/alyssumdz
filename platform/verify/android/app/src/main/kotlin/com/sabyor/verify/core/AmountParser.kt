package com.sabyor.verify.core

/**
 * يستخرج مبلغ «الإيداع» فقط من نص إشعار، ويعيده بالسنتيم (1 دج = 100).
 * لا يخزّن النص ولا يعيد أي جزء منه سوى المبلغ.
 * كلاس نقي بلا أي استيراد android.* ليُختبر على JVM.
 *
 * القواعد (متحفّظة عمداً):
 *  - يجب أن يحوي النص كلمة إيداع/crédit (أو أحد `body_hints` من الخادم) ولا يحوي كلمة سحب/débit.
 *  - يؤخذ أول مبلغ ينتهي بعملة (DA/DZD/دج) يقع بعد كلمة الإيداع، وتُستبعد المبالغ المسبوقة بـ«solde/الرصيد».
 *  - إن لم يوجد مبلغ بعد الكلمة المفتاحية يُقبل مبلغ وحيد فقط، وإلا يُتجاهل الإشعار.
 */
object AmountParser {

    private const val NUM = """(?:\d{1,3}(?:[ \u00A0\u202F.,']\d{3})+|\d+)(?:[.,]\d{1,2})?"""
    private val AMOUNT_RE = Regex(
        """(?<![\d.,])($NUM)[\s\u00A0\u202F]*(?:da|dzd|dz|\u062f\u062c|\u062f\.\u062c\.?|\u062f\u064a\u0646\u0627\u0631)(?![\p{L}])"""
    )

    private val CREDIT_WORDS = listOf(
        "credit", "versement", "virement recu", "approvisionn",
        "\u0625\u064a\u062f\u0627\u0639", "\u062f\u0627\u0626\u0646", "\u062a\u0645 \u0634\u062d\u0646", "\u062a\u062d\u0648\u064a\u0644 \u0648\u0627\u0631\u062f"
    )
    private val DEBIT_WORDS = listOf(
        "debit", "retrait", "prelevement", "achat",
        "\u0633\u062d\u0628", "\u062e\u0635\u0645", "\u0645\u062f\u064a\u0646"
    )
    private val BALANCE_WORDS = listOf("solde", "balance", "\u0631\u0635\u064a\u062f")

    /** المبلغ بالسنتيم، أو null إن لم يكن إشعار إيداع واضحاً. */
    fun parseCredit(text: String, extraCreditHints: List<String> = emptyList()): Long? {
        val t = fold(text)
        val creditWords = (CREDIT_WORDS + extraCreditHints.map { fold(it) }.filter { it.length >= 3 })
            .map { fold(it) }
        var creditEnd = -1
        for (w in creditWords) {
            val i = t.indexOf(w)
            if (i >= 0 && (creditEnd < 0 || i + w.length < creditEnd)) creditEnd = i + w.length
        }
        if (creditEnd < 0) return null
        if (DEBIT_WORDS.any { t.contains(fold(it)) }) return null

        val candidates = AMOUNT_RE.findAll(t).toList().filter { m ->
            val before = t.substring(maxOf(0, m.range.first - 14), m.range.first)
            BALANCE_WORDS.none { before.contains(it) }
        }
        val chosen = candidates.firstOrNull { it.range.first >= creditEnd }
            ?: candidates.singleOrNull()
            ?: return null
        return toMinor(chosen.groupValues[1])
    }

    /** يحوّل نصاً رقمياً («1 500,00» / «1.500,00» / «1,500.00» / «1500») إلى سنتيم، أو null. */
    fun toMinor(raw: String): Long? {
        val s = raw.replace(Regex("[ \u00A0\u202F']"), "")
        if (s.isEmpty()) return null
        val lastSep = s.lastIndexOfAny(charArrayOf('.', ','))
        var frac = ""
        val intPart: String
        if (lastSep >= 0) {
            val after = s.length - lastSep - 1
            intPart = when (after) {
                1, 2 -> { frac = s.substring(lastSep + 1); s.substring(0, lastSep) }
                3 -> s            // فاصل آلاف (لا دينار بثلاث خانات عشرية)
                else -> return null
            }
        } else intPart = s
        val intDigits = intPart.replace(".", "").replace(",", "")
        if (intDigits.isEmpty() || intDigits.length > 12 || !intDigits.all { it in '0'..'9' }) return null
        val cents = (frac + "00").substring(0, 2)
        val v = intDigits.toLong() * 100 + cents.toLong()
        return if (v > 0) v else null
    }

    /** أرقام عربية-هندية/فارسية → لاتينية، وفاصل عشري/آلاف عربي → . و , */
    fun normalizeDigits(s: String): String {
        val sb = StringBuilder(s.length)
        for (c in s) {
            sb.append(
                when (c) {
                    in '\u0660'..'\u0669' -> '0' + (c - '\u0660')
                    in '\u06F0'..'\u06F9' -> '0' + (c - '\u06F0')
                    '\u066B' -> '.'
                    '\u066C' -> ','
                    else -> c
                }
            )
        }
        return sb.toString()
    }

    /** توحيد للمطابقة: أرقام لاتينية، حروف صغيرة، إزالة التشكيل والإعجام اللاتيني، توحيد الألف والياء والتاء المربوطة. */
    internal fun fold(s: String): String {
        val sb = StringBuilder(s.length)
        for (ch in normalizeDigits(s).lowercase()) {
            when (ch) {
                '\u00e9', '\u00e8', '\u00ea', '\u00eb' -> sb.append('e')
                '\u00e0', '\u00e2', '\u00e4' -> sb.append('a')
                '\u00ee', '\u00ef' -> sb.append('i')
                '\u00f4', '\u00f6' -> sb.append('o')
                '\u00f9', '\u00fb', '\u00fc' -> sb.append('u')
                '\u00e7' -> sb.append('c')
                '\u0623', '\u0625', '\u0622' -> sb.append('\u0627')
                '\u0649' -> sb.append('\u064a')
                '\u0629' -> sb.append('\u0647')
                in '\u064B'..'\u065F', '\u0670', '\u0640' -> {}
                else -> sb.append(ch)
            }
        }
        return sb.toString()
    }
}
