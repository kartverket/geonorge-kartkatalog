package no.kartverket.geonorge.kartkatalog.distribution

import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import no.kartverket.geonorge.kartkatalog.i18n.Labels
import no.kartverket.geonorge.kartkatalog.i18n.Language
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.MetadataRecordSource
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.MetadataRecord
import no.kartverket.geonorge.kartkatalog.integrations.register.CodeList
import no.kartverket.geonorge.kartkatalog.integrations.solr.SolrClient
import no.kartverket.geonorge.kartkatalog.integrations.solr.SolrDocument
import no.kartverket.geonorge.kartkatalog.integrations.solr.SolrException
import no.kartverket.geonorge.kartkatalog.integrations.solr.parseDatasetServices
import no.kartverket.geonorge.kartkatalog.metadata.CodeListTranslator
import org.slf4j.LoggerFactory

@Serializable
data class Distribution(
    @SerialName("Uuid") val uuid: String,
    @SerialName("Protocol") val protocol: String?,
    @SerialName("Title") val title: String?,
)

class DistributionsService(
    private val solrClient: SolrClient,
    private val recordSource: MetadataRecordSource,
    private val codeListTranslator: CodeListTranslator,
) {
    private val log = LoggerFactory.getLogger(DistributionsService::class.java)

    /**
     * Distribusjoner for posten, relaterte poster og applikasjoner. Titler og protokollnavn gis på [language],
     * med fallback til norsk per felt.
     */
    suspend fun getDistributions(
        uuid: String,
        language: Language = Language.DEFAULT,
    ): List<Distribution> =
        coroutineScope {
            val record =
                recordSource.getRecordByUuid(uuid)
                    ?: throw IllegalStateException("Metadata not found: $uuid")
            val own = record.toDistributions(language)
            val solrDoc =
                try {
                    solrClient
                        .getMetadataByUuid(uuid)
                } catch (e: SolrException) {
                    log.warn("Failed to fetch related distributions from Solr for {}", uuid, e)
                    null
                }
            val relatedUuids = relatedUuids(solrDoc, record, uuid)
            val related =
                relatedUuids
                    .map { relatedUuid ->
                        async {
                            val relatedRecord =
                                recordSource.getRecordByUuid(relatedUuid)
                                    ?: throw IllegalStateException("Related metadata not found: $relatedUuid")
                            relatedRecord.toDistributions(language)
                        }
                    }.awaitAll()
                    .flatten()

            val applications =
                if (record.hierarchyLevel == "dataset") {
                    val applicationDocs = searchApplications(uuid, language)
                    applicationDocs.filter { it.uuid != uuid }.map {
                        Distribution(
                            uuid = it.uuid,
                            title = it.title,
                            protocol =
                                it.distributionProtocol?.let { protocol ->
                                    codeListTranslator.translate(CodeList.DISTRIBUTION_TYPES, protocol, language)
                                } ?: "",
                        )
                    }
                } else {
                    emptyList()
                }

            own + related + applications
        }

    private suspend fun searchApplications(
        uuid: String,
        language: Language,
    ): List<SolrDocument> {
        for (candidate in listOf(language, Language.NO).distinct()) {
            try {
                return solrClient.searchApplicationsForDataset(uuid, candidate)
            } catch (e: SolrException) {
                log.warn("Failed to fetch applications from Solr for {} ({})", uuid, candidate.code, e)
            }
        }
        return emptyList()
    }

    private fun relatedUuids(
        solrDoc: SolrDocument?,
        record: MetadataRecord,
        uuid: String,
    ): List<String> {
        fun refs(values: List<String>?) = parseDatasetServices(values).map { it.uuid }
        return when {
            // Previously read from the Solr field `applicationdataset`, which only exists in the solr `applications`
            // core and not in `metadata_all`; the GeoNetwork record's aggregateDataSetIdentifiers are used instead.
            record.hierarchyLevel == "software" -> record.aggregateDataSetIdentifiers
            solrDoc == null -> emptyList()
            record.hierarchyLevel == "service" -> refs(solrDoc.servicedataset) + refs(solrDoc.servicelayers)
            else -> refs(solrDoc.datasetservice)
        }.filter { it != uuid }.distinct()
    }

    private suspend fun MetadataRecord.toDistributions(language: Language): List<Distribution> {
        val formats = distributionInfo?.formats.orEmpty()
        val transferOptions = distributionInfo?.transferOptions.orEmpty()
        val hasDistributionName = !transferOptions.firstOrNull()?.name.isNullOrEmpty()
        val firstTransferProtocol = transferOptions.firstOrNull()?.protocol
        val protocols =
            formats.map { format ->
                val formatProtocol = format.onlineResources.firstOrNull()?.protocol
                formatProtocol?.takeIf { it.isNotEmpty() } ?: firstTransferProtocol
            } + transferOptions.drop(1).map { it.protocol }
        return protocols
            .distinct()
            .map { protocol ->
                val translated = codeListTranslator.translate(CodeList.DISTRIBUTION_TYPES, protocol, language)
                val isServiceLayer =
                    hierarchyLevel == "service" && hasDistributionName && translated in WMS_PROTOCOL_NAMES
                Distribution(
                    uuid = uuid,
                    protocol = if (isServiceLayer) Labels.type("servicelayer", language) else translated,
                    title = language.pick(title, englishTitle),
                )
            }
    }

    private companion object {
        val WMS_PROTOCOL_NAMES = setOf("WMS-tjeneste", "WMS service")
    }
}
