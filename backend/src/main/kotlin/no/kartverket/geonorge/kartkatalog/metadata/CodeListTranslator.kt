package no.kartverket.geonorge.kartkatalog.metadata

import no.kartverket.geonorge.kartkatalog.i18n.Language
import no.kartverket.geonorge.kartkatalog.integrations.register.CodeList
import no.kartverket.geonorge.kartkatalog.integrations.register.RegisterClient
import no.kartverket.geonorge.kartkatalog.integrations.register.RegisterCodeListItem
import org.slf4j.LoggerFactory
import kotlin.coroutines.cancellation.CancellationException

/**
 * Slår opp kodeverdier i Register-kodelister. Engelske lister hentes med `?lang=en`; feiler det,
 * brukes den norske listen slik at brukeren får norsk tekst framfor rå kodeverdier.
 */
class CodeListTranslator(
    private val registerClient: RegisterClient,
) {
    private val log = LoggerFactory.getLogger(CodeListTranslator::class.java)
    private val codeListCache =
        TimedCache<Pair<CodeList, Language>, List<RegisterCodeListItem>>("code_lists", ttlMillis = 24 * 60 * 60 * 1000)

    suspend fun translate(
        codeList: CodeList,
        value: String?,
        language: Language = Language.DEFAULT,
    ): String? {
        val codeValue = value?.takeIf { it.isNotBlank() } ?: return null
        return translate(getCodeListItems(codeList, language), codeValue)
    }

    fun translate(
        codeListItems: List<RegisterCodeListItem>?,
        value: String?,
    ): String? {
        val codeValue = value?.takeIf { it.isNotBlank() } ?: return null
        return findItem(codeListItems, codeValue)?.label ?: codeValue
    }

    suspend fun findItem(
        codeList: CodeList,
        value: String?,
        language: Language = Language.DEFAULT,
    ): RegisterCodeListItem? {
        val codeValue = value?.takeIf { it.isNotBlank() } ?: return null
        return findItem(getCodeListItems(codeList, language), codeValue)
    }

    fun findItem(
        codeListItems: List<RegisterCodeListItem>?,
        value: String?,
    ): RegisterCodeListItem? {
        val codeValue =
            value?.takeIf { it.isNotBlank() }
                ?: return null

        return codeListItems?.firstOrNull { item ->
            item.effectiveCodeValue.equals(
                codeValue,
                ignoreCase = true,
            ) ||
                item.documentReference.equals(codeValue, ignoreCase = true) ||
                item.label.equals(codeValue, ignoreCase = true)
        }
    }

    suspend fun getCodeListItems(
        codeList: CodeList,
        language: Language = Language.DEFAULT,
    ): List<RegisterCodeListItem>? =
        load(codeList, language)
            ?: if (language != Language.DEFAULT) load(codeList, Language.DEFAULT) else null

    private suspend fun load(
        codeList: CodeList,
        language: Language,
    ): List<RegisterCodeListItem>? =
        codeListCache.getOrFetch(codeList to language) {
            try {
                registerClient.getCodeList(codeList, language.code).containedItems
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                log.warn("Failed to fetch code list {} ({})", codeList, language.code, e)
                null
            }
        }
}
