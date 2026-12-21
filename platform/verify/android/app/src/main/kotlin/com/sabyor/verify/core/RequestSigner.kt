package com.sabyor.verify.core

import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * توقيع طلبات الجهاز (عقد docs/API.md):
 *   X-Signature = hex(HMAC-SHA256(secret, timestamp + "." + nonce + "." + sha256hex(body)))
 * على بايتات الجسم JSON الدقيقة المرسَلة. للطلبات بلا جسم (GET/POST فارغ) يُستعمل جسم فارغ.
 */
object RequestSigner {

    class SignedHeaders(
        val deviceId: String,
        val timestamp: String,
        val nonce: String,
        val signature: String,
    ) {
        fun asMap(): Map<String, String> = linkedMapOf(
            "X-Device-Id" to deviceId,
            "X-Timestamp" to timestamp,
            "X-Nonce" to nonce,
            "X-Signature" to signature,
        )
    }

    fun sha256Hex(data: ByteArray): String = toHex(MessageDigest.getInstance("SHA-256").digest(data))

    fun sign(secret: String, timestamp: String, nonce: String, body: ByteArray): String {
        val signingString = timestamp + "." + nonce + "." + sha256Hex(body)
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(secret.toByteArray(Charsets.UTF_8), "HmacSHA256"))
        return toHex(mac.doFinal(signingString.toByteArray(Charsets.UTF_8)))
    }

    fun headers(
        deviceId: String,
        secret: String,
        body: ByteArray,
        nowEpochSeconds: Long,
        nonce: String = randomNonce(),
    ): SignedHeaders {
        val ts = nowEpochSeconds.toString()
        return SignedHeaders(deviceId, ts, nonce, sign(secret, ts, nonce, body))
    }

    /** 16 بايت عشوائية آمنة بصيغة hex (32 خانة). */
    fun randomNonce(rng: SecureRandom = SecureRandom()): String {
        val b = ByteArray(16)
        rng.nextBytes(b)
        return toHex(b)
    }

    fun toHex(b: ByteArray): String {
        val hex = "0123456789abcdef"
        val sb = StringBuilder(b.size * 2)
        for (x in b) {
            val v = x.toInt() and 0xff
            sb.append(hex[v ushr 4]).append(hex[v and 0x0f])
        }
        return sb.toString()
    }
}
