package no.kartverket.geonorge.kartkatalog.i18n

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class LanguageTest {
    @Test
    fun `language prefers query then cookie then weighted Accept-Language`() {
        assertEquals(Language.NO, resolveLanguage(null, null, null))
        assertEquals(Language.EN, resolveLanguage("EN-us", "no", "nb-NO;q=1"))
        assertEquals(Language.NO, resolveLanguage(null, "no", "en-US;q=1"))
        assertEquals(Language.EN, resolveLanguage(null, "en", "no;q=1"))
        assertEquals(Language.EN, resolveLanguage(null, null, "nb-NO;q=0.4, en-US;q=0.8"))
        assertEquals(Language.EN, resolveLanguage(null, null, "fr-FR;q=1, en-GB;q=0.5"))
        assertEquals(Language.EN, resolveLanguage(null, null, "nb-NO;q=0, en-US;q=0.5"))
        assertEquals(Language.NO, resolveLanguage(null, null, "nb-NO;q=0.8, en-US;q=0.5"))
        assertEquals(Language.NO, resolveLanguage(null, null, "en-US;q=0, nn-NO;q=0.3"))
        assertEquals(Language.NO, resolveLanguage(null, null, "en-US;q=bogus"))
        assertEquals(Language.NO, resolveLanguage(null, null, "enough;q=1"))
        // An unsupported lang value falls through to cookie, then to Accept-Language, not straight to "no".
        assertEquals(Language.EN, resolveLanguage("invalid", "en", "no;q=1"))
        assertEquals(Language.EN, resolveLanguage("invalid", null, "en-US"))
        assertEquals(Language.NO, resolveLanguage("invalid", "invalid", null))
    }

    @Test
    fun `pick falls back to norwegian when english text is missing`() {
        assertEquals("Tittel", Language.NO.pick("Tittel", "Title"))
        assertEquals("Title", Language.EN.pick("Tittel", "Title"))
        assertEquals("Tittel", Language.EN.pick("Tittel", " "))
        assertNull(Language.EN.pick(null, null))
    }
}
