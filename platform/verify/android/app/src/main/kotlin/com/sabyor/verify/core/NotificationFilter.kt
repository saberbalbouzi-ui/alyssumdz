package com.sabyor.verify.core

import java.text.Normalizer

/** مدخل الفلترة: ما يقرؤه المستمع من الإشعار لحظياً فقط (لا يُخزَّن ولا يُرسَل). */
class NotificationInput(
    val packageName: String,
    val title: String?,
    val text: String?,
)

/** إعداد الفلترة: من الخادم (`GET /v1/device/config`) أو الافتراضي المحلي. */
data class FilterConfig(
    val senderPatterns: List<String>,
    val bodyHints: List<String>,
) {
    companion object {
        val DEFAULT = FilterConfig(
            senderPatterns = listOf("ECCP", "AlgeriePoste", "Alg\u00e9rie Poste", "CCP"),
            bodyHints = emptyList(),
        )
    }
}

sealed class FilterResult {
    /** تجاهل فوري: لا تخزين ولا إرسال. */
    object Ignore : FilterResult()
    /** إشعار إيداع صالح: المبلغ فقط بالسنتيم. */
    data class Credit(val amountMinor: Long) : FilterResult()
}

/**
 * بوابة ثلاثية: (1) حزمة تطبيق رسائل، (2) عنوان/مرسل يطابق sender_patterns، (3) نص إيداع بمبلغ.
 * أي فشل ⇒ Ignore فوراً. بلا استيراد android.*.
 */
class NotificationFilter(
    private val config: FilterConfig = FilterConfig.DEFAULT,
    private val ownPackage: String = "com.sabyor.verify",
) {
    fun evaluate(n: NotificationInput): FilterResult {
        if (!isMessagingPackage(n.packageName)) return FilterResult.Ignore
        val title = n.title ?: return FilterResult.Ignore
        if (!senderMatches(title)) return FilterResult.Ignore
        val body = n.text ?: return FilterResult.Ignore
        if (body.length > MAX_TEXT) return FilterResult.Ignore
        val amount = AmountParser.parseCredit(body, config.bodyHints) ?: return FilterResult.Ignore
        return FilterResult.Credit(amount)
    }

    fun isMessagingPackage(pkg: String): Boolean {
        if (pkg == ownPackage) return false
        if (pkg in KNOWN_SMS_PACKAGES) return true
        val p = pkg.lowercase()
        // أي تطبيق يُسمّى رسائل/SMS/MMS (احتياط لاختلاف الشركات). لا يشمل واتساب/ماسنجر/تيليغرام.
        return p.contains(".mms") || p.contains(".sms") || p.endsWith(".messaging") || p.contains(".messaging.") ||
            p.endsWith(".message") || p.contains(".conversations")
    }

    fun senderMatches(title: String): Boolean {
        val t = normalizeSender(title)
        if (t.isEmpty()) return false
        return config.senderPatterns.any { p ->
            val np = normalizeSender(p)
            np.length >= 2 && t.contains(np)
        }
    }

    companion object {
        const val MAX_TEXT = 2000

        val KNOWN_SMS_PACKAGES = setOf(
            "com.google.android.apps.messaging",
            "com.samsung.android.messaging",
            "com.android.mms",
            "com.android.messaging",
            "com.oneplus.mms",
            "com.huawei.message",
            "com.miui.mms",
            "com.coloros.mms",
            "com.sonyericsson.conversations",
            "com.motorola.messaging",
            "com.htc.sense.mms",
        )

        /** يحذف المسافات والترقيم والتشكيل ويوحّد الحالة: «Algérie Poste» ⇒ «algerieposte». */
        fun normalizeSender(s: String): String {
            val d = Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD)
            val sb = StringBuilder(d.length)
            for (c in d) {
                val type = Character.getType(c)
                if (type == Character.NON_SPACING_MARK.toInt()) continue
                if (Character.isLetterOrDigit(c)) sb.append(c)
            }
            return sb.toString()
        }
    }
}
