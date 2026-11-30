package no.kartverket.geonorge.kartkatalog.metadata

import no.kartverket.geonorge.kartkatalog.i18n.Language
import no.kartverket.geonorge.kartkatalog.integrations.register.RegisterClient
import org.slf4j.LoggerFactory
import kotlin.coroutines.cancellation.CancellationException

class HvdResolver(
    private val registerClient: RegisterClient,
) {
    private val log = LoggerFactory.getLogger(HvdResolver::class.java)
    private val cache = TimedCache<Language, Set<String>>("hvd_categories", ttlMillis = 24 * 60 * 60 * 1000)

    /** Gyldige HVD-kategorier fra Register (`hvd-kategorier`) med navn på valgt språk. */
    suspend fun getCategories(language: Language = Language.DEFAULT): Set<String>? =
        cache.getOrFetch(language) {
            try {
                registerClient
                    .getCodeListByName("hvd-kategorier", language.code)
                    .containedItems
                    // Register oversetter statusen også: "Gyldig" på norsk, "Valid" på engelsk.
                    .filter { it.status == "Gyldig" || it.status == "Valid" }
                    .map { it.label }
                    .toSet()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                log.warn("Failed to fetch hvd-kategorier code list (${language.code})", e)
                null
            }
        }
}
