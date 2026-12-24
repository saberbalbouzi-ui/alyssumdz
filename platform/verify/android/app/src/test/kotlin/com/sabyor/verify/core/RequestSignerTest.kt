package com.sabyor.verify.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RequestSignerTest {
    private val secret = "s3cr3t-key"
    private val ts = "1760000000"
    private val nonce = "00112233445566778899aabbccddeeff"
    private val body = "{\"events\":[]}"

    @Test fun bodyHashVector() {
        assertEquals(
            "24de1c4a19c43ad41b013f13dcd858c17b0daa7f33a53f19913e5b11366d1c2e",
            RequestSigner.sha256Hex(body.toByteArray(Charsets.UTF_8)),
        )
    }

    @Test fun emptyBodyHash() {
        assertEquals(
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
            RequestSigner.sha256Hex(ByteArray(0)),
        )
    }

    @Test fun signatureVector() {
        assertEquals(
            "6162a9931d0b62eb31cb90f0f66da0db84a118fb94fbfa2a8c182fc4e0809a7b",
            RequestSigner.sign(secret, ts, nonce, body.toByteArray(Charsets.UTF_8)),
        )
    }

    @Test fun headersCarryAllFour() {
        val h = RequestSigner.headers("dev_1", secret, body.toByteArray(), 1760000000L, nonce)
        val m = h.asMap()
        assertEquals("dev_1", m["X-Device-Id"])
        assertEquals(ts, m["X-Timestamp"])
        assertEquals(nonce, m["X-Nonce"])
        assertEquals("6162a9931d0b62eb31cb90f0f66da0db84a118fb94fbfa2a8c182fc4e0809a7b", m["X-Signature"])
    }

    @Test fun anyChangeChangesSignature() {
        val base = RequestSigner.sign(secret, ts, nonce, body.toByteArray())
        assertNotEquals(base, RequestSigner.sign("other", ts, nonce, body.toByteArray()))
        assertNotEquals(base, RequestSigner.sign(secret, "1760000001", nonce, body.toByteArray()))
        assertNotEquals(base, RequestSigner.sign(secret, ts, "ff" + nonce.substring(2), body.toByteArray()))
        assertNotEquals(base, RequestSigner.sign(secret, ts, nonce, "{\"events\": []}".toByteArray()))
    }

    @Test fun nonceIs32HexAndRandom() {
        val a = RequestSigner.randomNonce()
        val b = RequestSigner.randomNonce()
        assertTrue(Regex("[0-9a-f]{32}").matches(a))
        assertNotEquals(a, b)
    }
}
