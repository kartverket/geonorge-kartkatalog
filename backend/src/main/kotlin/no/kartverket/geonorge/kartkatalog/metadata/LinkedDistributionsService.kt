package no.kartverket.geonorge.kartkatalog.metadata

import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import no.kartverket.geonorge.kartkatalog.download.DownloadItem
import no.kartverket.geonorge.kartkatalog.i18n.Language
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.MetadataRecordSource
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.MetadataRecord
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.OnlineResource
import no.kartverket.geonorge.kartkatalog.integrations.solr.SolrClient
import no.kartverket.geonorge.kartkatalog.integrations.solr.SolrDocument
import no.kartverket.geonorge.kartkatalog.integrations.solr.parseDatasetServices
import no.kartverket.geonorge.kartkatalog.integrations.solr.resolveMapCapability
import no.kartverket.geonorge.kartkatalog.metadata.models.LinkedDistribution
import no.kartverket.geonorge.kartkatalog.metadata.models.LinkedDistributions

class LinkedDistributionsService(
    private val solrClient: SolrClient,
    private val recordSource: MetadataRecordSource,
) {
    /** Tittel og organisasjon i relaterte kort hentes på [language], med fallback til norsk. */
    suspend fun getLinkedDistributions(
        uuid: String,
        language: Language = Language.DEFAULT,
    ): LinkedDistributions {
        val solrDoc = solrClient.getMetadataByUuid(uuid) ?: return LinkedDistributions()

        return when (solrDoc.type) {
            "service" -> getServiceLinkedDistributions(solrDoc, uuid, language)
            "servicelayer" -> getServiceLayerLinkedDistributions(solrDoc, uuid, language)
            "software" -> getApplicationLinkedDistributions(uuid, language)
            else -> getDatasetLinkedDistributions(solrDoc, uuid, language)
        }
    }

    private suspend fun getDatasetLinkedDistributions(
        solrDoc: SolrDocument,
        uuid: String,
        language: Language,
    ): LinkedDistributions =
        coroutineScope {
            val relatedServices =
                parseDatasetServices(solrDoc.datasetservice)
                    .filter { it.uuid != uuid }

            val viewRefs =
                relatedServices.filter {
                    DistributionProtocols.isViewService(it.protocol)
                }
            val downloadRefs =
                relatedServices.filter {
                    DistributionProtocols.isDownloadService(it.protocol)
                }

            val applicationDocs =
                solrClient
                    .searchApplicationsForDataset(uuid)
                    .filter { it.uuid != uuid }

            val seriesMemberRefs =
                parseDatasetServices(solrDoc.seriedatasets)
                    .filter { it.uuid != uuid }

            val parentSeriesRefs =
                parseDatasetServices(listOfNotNull(solrDoc.serie))
                    .filter { it.uuid != uuid }

            val relatedUuids =
                buildList {
                    applicationDocs.mapTo(this) { it.uuid }
                    viewRefs.mapTo(this) { it.uuid }
                    downloadRefs.mapTo(this) { it.uuid }
                    seriesMemberRefs.mapTo(this) { it.uuid }
                    parentSeriesRefs.mapTo(this) { it.uuid }
                }
            val solrDocsByUuid = solrClient.getMetadataByUuids(relatedUuids).associateBy { it.uuid }

            val applicationsDeferred =
                applicationDocs.map {
                    async {
                        fetchLinkedDistribution(it.uuid, null, solrDocsByUuid, language)
                    }
                }

            val viewServicesDeferred =
                viewRefs.map {
                    async {
                        fetchLinkedDistribution(it.uuid, it.protocol, solrDocsByUuid, language)
                    }
                }

            val downloadServicesDeferred =
                downloadRefs.map {
                    async {
                        fetchLinkedDistribution(it.uuid, it.protocol, solrDocsByUuid, language)
                    }
                }

            val seriesMembersDeferred =
                seriesMemberRefs.map {
                    async {
                        fetchLinkedDistribution(
                            it.uuid,
                            it.protocol,
                            solrDocsByUuid,
                            language,
                            preferDownloadProtocol = true,
                        )
                    }
                }

            val parentSeriesDeferred =
                parentSeriesRefs.map {
                    async {
                        fetchLinkedDistribution(
                            it.uuid,
                            it.protocol,
                            solrDocsByUuid,
                            language,
                            preferDownloadProtocol = true,
                        )
                    }
                }

            LinkedDistributions(
                applications = applicationsDeferred.awaitAll().filterNotNull(),
                viewServices = viewServicesDeferred.awaitAll().filterNotNull(),
                downloadServices = downloadServicesDeferred.awaitAll().filterNotNull(),
                seriesMembers = seriesMembersDeferred.awaitAll().filterNotNull(),
                parentSeries = parentSeriesDeferred.awaitAll().filterNotNull(),
            )
        }

    private suspend fun getServiceLinkedDistributions(
        solrDoc: SolrDocument,
        uuid: String,
        language: Language,
    ): LinkedDistributions =
        coroutineScope {
            val datasetRefs = parseDatasetServices(solrDoc.servicedataset).filter { it.uuid != uuid }
            val layerRefs = parseDatasetServices(solrDoc.servicelayers).filter { it.uuid != uuid }

            val relatedUuids = datasetRefs.map { it.uuid } + layerRefs.map { it.uuid }
            val solrDocsByUuid = solrClient.getMetadataByUuids(relatedUuids).associateBy { it.uuid }

            val relatedDatasetsDeferred =
                datasetRefs.map { async { fetchLinkedDistribution(it.uuid, it.protocol, solrDocsByUuid, language) } }
            val serviceLayersDeferred =
                layerRefs.map { async { fetchLinkedDistribution(it.uuid, it.protocol, solrDocsByUuid, language) } }

            LinkedDistributions(
                relatedDatasets = relatedDatasetsDeferred.awaitAll().filterNotNull(),
                serviceLayers = serviceLayersDeferred.awaitAll().filterNotNull(),
            )
        }

    private suspend fun getServiceLayerLinkedDistributions(
        solrDoc: SolrDocument,
        uuid: String,
        language: Language,
    ): LinkedDistributions =
        coroutineScope {
            val datasetRefs = parseDatasetServices(solrDoc.servicedataset).filter { it.uuid != uuid }
            val parentServiceRefs =
                parseDatasetServices(listOfNotNull(solrDoc.parentidentifier)).filter { it.uuid != uuid }

            val relatedUuids = datasetRefs.map { it.uuid } + parentServiceRefs.map { it.uuid }
            val solrDocsByUuid = solrClient.getMetadataByUuids(relatedUuids).associateBy { it.uuid }

            val relatedDatasetsDeferred =
                datasetRefs.map { async { fetchLinkedDistribution(it.uuid, it.protocol, solrDocsByUuid, language) } }
            val parentServiceDeferred =
                parentServiceRefs.map {
                    async {
                        fetchLinkedDistribution(
                            it.uuid,
                            it.protocol,
                            solrDocsByUuid,
                            language,
                        )
                    }
                }

            LinkedDistributions(
                relatedDatasets = relatedDatasetsDeferred.awaitAll().filterNotNull(),
                parentService = parentServiceDeferred.awaitAll().filterNotNull(),
            )
        }

    // Related datasets were previously read from the Solr field `applicationdataset`, but that field only exists
    // in the `applications` core, and the lookup now goes through `metadata_all`. They are therefore read from
    // gmd:aggregationInfo/aggregateDataSetIdentifier in the GeoNetwork record instead.
    private suspend fun getApplicationLinkedDistributions(
        uuid: String,
        language: Language,
    ): LinkedDistributions {
        val record = recordSource.getRecordByUuid(uuid) ?: return LinkedDistributions()

        return coroutineScope {
            val datasetUuids = record.aggregateDataSetIdentifiers.filter { it != uuid }
            val solrDocsByUuid = solrClient.getMetadataByUuids(datasetUuids).associateBy { it.uuid }

            // The protocol used to come from the `applicationdataset` entry; the dataset's own Solr document
            // carries the same distribution protocol, so the card URL is resolved the same way as before.
            val relatedDatasetsDeferred =
                datasetUuids.map {
                    async {
                        fetchLinkedDistribution(
                            it,
                            solrDocsByUuid[it]?.distributionProtocol,
                            solrDocsByUuid,
                            language,
                        )
                    }
                }

            LinkedDistributions(relatedDatasets = relatedDatasetsDeferred.awaitAll().filterNotNull())
        }
    }

    private suspend fun fetchLinkedDistribution(
        relatedUuid: String,
        protocol: String?,
        solrDocsByUuid: Map<String, SolrDocument>,
        language: Language,
        preferDownloadProtocol: Boolean = false,
    ): LinkedDistribution? {
        val record = recordSource.getRecordByUuid(relatedUuid) ?: return null
        return record.toLinkedDistribution(protocol, solrDocsByUuid[relatedUuid], language, preferDownloadProtocol)
    }

    private fun MetadataRecord.toLinkedDistribution(
        protocol: String?,
        solrDoc: SolrDocument?,
        language: Language,
        preferDownloadProtocol: Boolean = false,
    ): LinkedDistribution {
        val allResources =
            distributionInfo?.formats.orEmpty().flatMap {
                it.onlineResources
            }
        val downloadResource =
            if (preferDownloadProtocol) {
                allResources.firstOrNull { it.protocol.equals("GEONORGE:DOWNLOAD", ignoreCase = true) }
            } else {
                null
            }
        val effectiveProtocol = downloadResource?.protocol ?: protocol
        val url = downloadResource?.url ?: allResources.findUrlForProtocol(protocol)
        val ownViewServiceResource = allResources.firstOrNull { DistributionProtocols.isViewService(it.protocol) }
        val mapCapability = solrDoc?.resolveMapCapability()

        return LinkedDistribution(
            uuid = uuid,
            title = language.pick(title, englishTitle).orEmpty(),
            organization = language.pick(metadataContact.organization, metadataContact.organizationEnglish),
            typeTranslated = null,
            seriesType = hierarchyLevelName,
            thumbnailUrl =
                thumbnails
                    .firstOrNull {
                        it.type?.equals("medium", ignoreCase = true) == true
                    }?.url
                    ?: thumbnails.firstOrNull()?.url,
            distributionUrl = url,
            distributionProtocol = effectiveProtocol,
            getCapabilitiesUrl = if (effectiveProtocol != null) url else null,
            showMapLink = (mapCapability?.showMapLink == true) || ownViewServiceResource != null,
            mapCapabilitiesUrl = mapCapability?.mapCapabilitiesUrl ?: ownViewServiceResource?.url,
            hierarchyLevel = hierarchyLevel,
            accessState = resolveAccessState(this),
            thematicSeriesDownloadItem = DownloadItem.fromThematicSeries(solrDoc?.serie),
        )
    }

    private fun List<OnlineResource>.findUrlForProtocol(protocol: String?): String? =
        if (protocol.isNullOrBlank()) {
            singleOrNull()?.url
        } else {
            firstOrNull { it.protocol.equals(protocol, ignoreCase = true) }?.url
        }
}
