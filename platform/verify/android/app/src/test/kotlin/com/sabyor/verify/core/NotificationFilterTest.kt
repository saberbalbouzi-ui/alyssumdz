package com.sabyor.verify.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NotificationFilterTest {
    private val f = NotificationFilter()
    private val sms = "com.google.android.apps.messaging"
    private val body = "Votre compte a \u00e9t\u00e9 cr\u00e9dit\u00e9 de 1 500,00 DA"

    @Test fun validCredit() =
        assertEquals(FilterResult.Credit(150000L), f.evaluate(NotificationInput(sms, "ECCP", body)))

    @Test fun senderAccentAndSpaceInsensitive() =
        assertEquals(FilterResult.Credit(150000L), f.evaluate(NotificationInput("com.samsung.android.messaging", "Alg\u00e9rie  Poste", body)))

    @Test fun wrongPackageIgnored() {
        assertEquals(FilterResult.Ignore, f.evaluate(NotificationInput("com.whatsapp", "ECCP", body)))
        assertEquals(FilterResult.Ignore, f.evaluate(NotificationInput("com.facebook.orca", "ECCP", body)))
        assertEquals(FilterResult.Ignore, f.evaluate(NotificationInput("com.sabyor.verify", "ECCP", body)))
    }

    @Test fun wrongSenderIgnored() {
        assertEquals(FilterResult.Ignore, f.evaluate(NotificationInput(sms, "Ahmed", body)))
        assertEquals(FilterResult.Ignore, f.evaluate(NotificationInput(sms, null, body)))
        assertEquals(FilterResult.Ignore, f.evaluate(NotificationInput(sms, "", body)))
    }

    @Test fun nonCreditTextIgnored() {
        assertEquals(FilterResult.Ignore, f.evaluate(NotificationInput(sms, "ECCP", "Code OTP 123456")))
        assertEquals(FilterResult.Ignore, f.evaluate(NotificationInput(sms, "ECCP", null)))
    }

    @Test fun oversizedTextIgnored() =
        assertEquals(FilterResult.Ignore, f.evaluate(NotificationInput(sms, "ECCP", body + " ".repeat(3000))))

    @Test fun messagingPackageHeuristic() {
        assertTrue(f.isMessagingPackage("com.vendor.android.mms"))
        assertTrue(f.isMessagingPackage("com.google.android.apps.messaging"))
        assertFalse(f.isMessagingPackage("org.telegram.messenger"))
        assertFalse(f.isMessagingPackage("com.whatsapp"))
    }

    @Test fun serverPatternsReplaceDefaults() {
        val g = NotificationFilter(FilterConfig(listOf("PosteDZ"), emptyList()))
        assertEquals(FilterResult.Ignore, g.evaluate(NotificationInput(sms, "ECCP", body)))
        assertEquals(FilterResult.Credit(150000L), g.evaluate(NotificationInput(sms, "Poste-DZ", body)))
    }

    @Test fun normalizeSender() {
        assertEquals("algerieposte", NotificationFilter.normalizeSender("Alg\u00e9rie Poste"))
        assertEquals("eccp", NotificationFilter.normalizeSender(" E.C.C.P "))
    }
}
