package no.kartverket.geonorge.kartkatalog.i18n

import java.text.Collator
import java.util.Locale

/** Språkene API-et kan svare på. Norsk er standard og reserve når engelsk tekst mangler. */
enum class Language(
    val code: String,
    private val locale: Locale,
) {
    NO("no", Locale.forLanguageTag("nb")),
    EN("en", Locale.ENGLISH),
    ;

    val isEnglish: Boolean get() = this == EN

    val collator: Comparator<String>
        get() = Collator.getInstance(locale).let { c -> Comparator { a, b -> c.compare(a, b) } }

    /** Velger engelsk tekst når den finnes og språket er engelsk, ellers norsk. */
    fun pick(
        norwegian: String?,
        english: String?,
    ): String? = if (isEnglish && !english.isNullOrBlank()) english else norwegian

    companion object {
        val DEFAULT = NO

        private val languageTag = Regex("""^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$""")

        /** Tolker en språkkode som en, no, nb, nn eller en-GB. Returnerer null for språk som ikke støttes. */
        fun fromTag(tag: String?): Language? {
            val value = tag?.trim()?.takeIf { it.isNotEmpty() } ?: return null
            if (!languageTag.matches(value)) return null
            return when (value.substringBefore('-').lowercase()) {
                "en" -> EN
                "no", "nb", "nn" -> NO
                else -> null
            }
        }
    }
}

/** Tekst med norsk og engelsk variant. */
data class Localized(
    val no: String,
    val en: String = no,
) {
    operator fun get(language: Language): String = if (language.isEnglish) en else no
}
