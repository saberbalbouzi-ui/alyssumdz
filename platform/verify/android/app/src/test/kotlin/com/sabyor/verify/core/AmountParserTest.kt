package com.sabyor.verify.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AmountParserTest {
    private fun p(s: String, hints: List<String> = emptyList()) = AmountParser.parseCredit(s, hints)

    @Test fun frenchSpaceThousandsComma() = assertEquals(150000L, p("Votre compte a \u00e9t\u00e9 cr\u00e9dit\u00e9 de 1 500,00 DA"))
    @Test fun dotThousandsCommaDecimalDZD() = assertEquals(150000L, p("Votre compte CCP a \u00e9t\u00e9 cr\u00e9dit\u00e9 de 1.500,00 DZD le 12/05"))
    @Test fun plainInteger() = assertEquals(150000L, p("Votre compte a \u00e9t\u00e9 cr\u00e9dit\u00e9 de 1500 DA"))
    @Test fun nbspThousands() = assertEquals(150000L, p("cr\u00e9dit\u00e9 de 1\u00A0500,00\u00A0DA"))
    @Test fun englishFormat() = assertEquals(150000L, p("Credit de 1,500.00 DA"))
    @Test fun threeDigitGroupWithoutDecimalIsThousands() = assertEquals(150000L, p("Votre compte a \u00e9t\u00e9 cr\u00e9dit\u00e9 de 1.500 DA"))
    @Test fun arabicIndicDigitsAndSeparators() = assertEquals(150000L, p("\u062a\u0645 \u0625\u064a\u062f\u0627\u0639 \u0661\u066c\u0665\u0660\u0660\u066b\u0660\u0660 \u062f\u062c \u0641\u064a \u062d\u0633\u0627\u0628\u0643"))
    @Test fun arabicIndicPlain() = assertEquals(250000L, p("\u062a\u0645 \u0625\u064a\u062f\u0627\u0639 \u0662\u0665\u0660\u0660 \u062f\u062c \u0641\u064a \u062d\u0633\u0627\u0628\u0643\u0645"))
    @Test fun smallDecimals() = assertEquals(25050L, p("cr\u00e9dit\u00e9 de 250,50 DA"))

    @Test fun balanceAfterIsNotPicked() = assertEquals(1234567L, p("Votre compte a \u00e9t\u00e9 cr\u00e9dit\u00e9 de 12 345,67 DA. Solde: 99 000,00 DA"))
    @Test fun balanceBeforeIsNotPicked() = assertEquals(25050L, p("Solde: 99 000,00 DA. Votre compte a \u00e9t\u00e9 cr\u00e9dit\u00e9 de 250,50 DA"))

    @Test fun debitIgnored() = assertNull(p("Votre compte a \u00e9t\u00e9 d\u00e9bit\u00e9 de 1 500,00 DA"))
    @Test fun creditWithoutAmountIgnored() = assertNull(p("Votre compte a \u00e9t\u00e9 cr\u00e9dit\u00e9"))
    @Test fun otpMentioningCreditIgnored() = assertNull(p("Code de v\u00e9rification 123456, cr\u00e9dit"))
    @Test fun unrelatedIgnored() = assertNull(p("Rendez-vous demain \u00e0 10h"))
    @Test fun balanceOnlyIgnored() = assertNull(p("Votre solde est de 5 000,00 DA cr\u00e9dit disponible"))
    @Test fun zeroIgnored() = assertNull(p("cr\u00e9dit\u00e9 de 0,00 DA"))
    @Test fun serverBodyHint() = assertEquals(70000L, p("Encaissement de 700,00 DA", listOf("Encaissement")))
    @Test fun withoutHintIgnored() = assertNull(p("Encaissement de 700,00 DA"))

    @Test fun toMinorEdgeCases() {
        assertEquals(100L, AmountParser.toMinor("1"))
        assertEquals(150L, AmountParser.toMinor("1,5"))
        assertEquals(123456789L, AmountParser.toMinor("1 234 567,89"))
        assertNull(AmountParser.toMinor("1,2345"))
        assertNull(AmountParser.toMinor(""))
    }
}
