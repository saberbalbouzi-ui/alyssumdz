package com.sabyor.verify.core

import java.security.MessageDigest

/** الحقول المستخرجة فقط — لا نص، لا مرسل، لا رقم هاتف. */
data class SmsEvent(
    val eid: String,
    val amountMinor: Long,
    val smsAt: Long,           // epoch ms (وقت نشر الإشعار)
    val kind: String = KIND_ECCP_CREDIT,
) {
    companion object { const val KIND_ECCP_CREDIT = "eccp_credit" }
}

object EventFactory {
    private const val SALT = "sabyor-verify-eid-v1"

    /**
     * eid حتمي (UUID صيغة v5-مشابهة من SHA-256): نفس مفتاح الإشعار + وقت النشر ⇒ نفس eid،
     * فإعادة نشر الإشعار نفسه لا تُنتج حدثاً جديداً. المفتاح نفسه لا يُخزَّن (يُهشَّر فقط).
     */
    fun eid(notificationKey: String, postTimeMs: Long): String {
        val h = MessageDigest.getInstance("SHA-256")
            .digest("$SALT|$notificationKey|$postTimeMs".toByteArray(Charsets.UTF_8))
        val b = h.copyOfRange(0, 16)
        b[6] = ((b[6].toInt() and 0x0f) or 0x50).toByte()   // version 5
        b[8] = ((b[8].toInt() and 0x3f) or 0x80).toByte()   // variant RFC 4122
        val hex = RequestSigner.toHex(b)
        return hex.substring(0, 8) + "-" + hex.substring(8, 12) + "-" + hex.substring(12, 16) + "-" +
            hex.substring(16, 20) + "-" + hex.substring(20, 32)
    }

    fun create(notificationKey: String, postTimeMs: Long, amountMinor: Long): SmsEvent =
        SmsEvent(eid = eid(notificationKey, postTimeMs), amountMinor = amountMinor, smsAt = postTimeMs)
}

/** بناء أجسام JSON يدوياً لضمان بايتات حتمية (لا اعتماد على org.json) ويُوقَّع الجسم نفسه. */
object Json {
    fun eventsBody(events: List<SmsEvent>): String =
        "{\"events\":[" + events.joinToString(",") {
            "{\"eid\":${quote(it.eid)},\"amount_minor\":${it.amountMinor},\"sms_at\":${it.smsAt},\"kind\":${quote(it.kind)}}"
        } + "]}"

    fun heartbeatBody(appVersion: String): String = "{\"app_version\":${quote(appVersion)}}"

    fun pairBody(code: String, name: String): String = "{\"code\":${quote(code)},\"name\":${quote(name)}}"

    const val EMPTY_OBJECT = "{}"

    fun quote(s: String): String {
        val sb = StringBuilder(s.length + 2).append('"')
        for (c in s) {
            when {
                c == '"' -> sb.append("\\\"")
                c == '\\' -> sb.append("\\\\")
                c == '\n' -> sb.append("\\n")
                c == '\r' -> sb.append("\\r")
                c == '\t' -> sb.append("\\t")
                c < ' ' -> sb.append(String.format("\\u%04x", c.code))
                else -> sb.append(c)
            }
        }
        return sb.append('"').toString()
    }
}
