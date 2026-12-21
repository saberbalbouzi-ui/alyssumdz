package com.sabyor.verify.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EventFactoryTest {
    private val key = "0|com.google.android.apps.messaging|1234|null|10100"

    @Test fun eidVectorMatchesNodeImplementation() {
        assertEquals("815800dd-a957-5869-84c1-b26ecc3c03c3", EventFactory.eid(key, 1760000000000L))
    }

    @Test fun eidIsDeterministicAndSensitive() {
        assertEquals(EventFactory.eid(key, 5L), EventFactory.eid(key, 5L))
        assertNotEquals(EventFactory.eid(key, 5L), EventFactory.eid(key, 6L))
        assertNotEquals(EventFactory.eid(key, 5L), EventFactory.eid(key + "x", 5L))
        assertTrue(Regex("[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}").matches(EventFactory.eid(key, 5L)))
    }

    @Test fun createHasOnlyExtractedFields() {
        val e = EventFactory.create(key, 1760000000000L, 150000)
        assertEquals(150000L, e.amountMinor)
        assertEquals(1760000000000L, e.smsAt)
        assertEquals("eccp_credit", e.kind)
    }

    @Test fun emptyEventsBodyIsExactContractBytes() {
        assertEquals("{\"events\":[]}", Json.eventsBody(emptyList()))
    }

    @Test fun eventsBodyShape() {
        val e = SmsEvent("815800dd-a957-5869-84c1-b26ecc3c03c3", 150000, 1760000000000L)
        assertEquals(
            "{\"events\":[{\"eid\":\"815800dd-a957-5869-84c1-b26ecc3c03c3\",\"amount_minor\":150000,\"sms_at\":1760000000000,\"kind\":\"eccp_credit\"}]}",
            Json.eventsBody(listOf(e)),
        )
    }

    @Test fun jsonQuoteEscapes() {
        assertEquals("\"a\\\"b\\\\c\\n\"", Json.quote("a\"b\\c\n"))
        assertEquals("{\"code\":\"123456\",\"name\":\"Pixel \\\"7\\\"\"}", Json.pairBody("123456", "Pixel \"7\""))
        assertEquals("{\"app_version\":\"1.0.0\"}", Json.heartbeatBody("1.0.0"))
    }
}
