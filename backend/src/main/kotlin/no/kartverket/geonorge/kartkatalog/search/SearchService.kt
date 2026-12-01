package no.kartverket.geonorge.kartkatalog.search

import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import no.kartverket.geonorge.kartkatalog.download.DownloadItem
import no.kartverket.geonorge.kartkatalog.i18n.Labels
import no.kartverket.geonorge.kartkatalog.i18n.Language
import no.kartverket.geonorge.kartkatalog.integrations.solr.RelatedServiceReference
import no.kartverket.geonorge.kartkatalog.integrations.solr.parseDatasetServices
import no.kartverket.geonorge.kartkatalog.integrations.solr.resolveMapCapability
import no.kartverket.geonorge.kartkatalog.metadata.AreaResolver
import no.kartverket.geonorge.kartkatalog.metadata.HvdResolver
import no.kartverket.geonorge.kartkatalog.metadata.NationalInitiatives

class SearchService(
    private val engine: SearchEngine,
    private val areaResolver: AreaResolver,
    private val hvdResolver: HvdResolver,
) {
    internal suspend fun searchHits(
        request: SearchRequest,
        language: Language = Language.DEFAULT,
    ): SearchHits = engine.search(SearchQueryBuilder.build(request), request.text, language)

    /** Søker i kjernen for [language] og gir typer, fasettnavn og initiativ på samme språk. */
    suspend fun search(
        request: SearchRequest,
        language: Language = Language.DEFAULT,
    ): SearchResponse =
        coroutineScope {
            val normalized = request.normalized()
            val hits = searchHits(normalized, language)
            val fylkeNamesDeferred = async { areaResolver.getFylkeNames().orEmpty() }
            val hvdCategoriesDeferred = async { hvdCategories(language) }
            val fylkeNames = fylkeNamesDeferred.await()
            val hvdCategories = hvdCategoriesDeferred.await()

            SearchResponse(
                numFound = hits.numFound,
                limit = normalized.limit,
                offset = normalized.offset,
                results =
                    hits.documents
                        .map { doc -> async { doc.toSearchResultItem(language) } }
                        .awaitAll(),
                facets = hits.facets.toSearchFacets(fylkeNames, hvdCategories, language),
            )
        }

    // The English core may carry Norwegian values where no English keyword exists, so English matches both.
    private suspend fun hvdCategories(language: Language): Set<String> =
        coroutineScope {
            val norwegian = async { hvdResolver.getCategories().orEmpty() }
            val english = if (language.isEnglish) async { hvdResolver.getCategories(language).orEmpty() } else null
            norwegian.await() + english?.await().orEmpty()
        }

    private fun List<String>?.firstUrlForProtocol(protocol: String): String? =
        this
            .orEmpty()
            .asSequence()
            .map { it.split("|") }
            .filter { parts -> !parts.getOrNull(2).isNullOrBlank() }
            .firstOrNull { parts -> parts.getOrNull(1) == protocol }
            ?.getOrNull(2)

    private suspend fun getSeriesMemberDetails(doc: SearchHit): List<RelatedServiceReference> {
        val seriesMemberRefs = parseDatasetServices(doc.seriedatasets)
        if (seriesMemberRefs.isEmpty()) return emptyList()

        val fullDocsByUuid =
            engine.getMetadataByUuids(seriesMemberRefs.map { it.uuid }).associateBy { it.uuid }

        return seriesMemberRefs.mapNotNull { ref ->
            val downloadUrl =
                fullDocsByUuid[ref.uuid]?.distributions.firstUrlForProtocol("GEONORGE:DOWNLOAD")
                    ?: return@mapNotNull null

            ref.copy(protocol = "GEONORGE:DOWNLOAD", distributionUrl = downloadUrl)
        }
    }

    private fun Map<String, List<SearchFacetCount>>.toSearchFacets(
        fylkeNames: Map<String, String>,
        hvdCategories: Set<String>,
        language: Language,
    ): List<SearchFacet> =
        this
            .map { (facetField, values) ->
                SearchFacet(
                    facetField = facetField,
                    label = Labels.facets[facetField]?.get(language),
                    values = values.toFacetValues(facetField, fylkeNames, hvdCategories, language),
                )
            }.sortedWith(compareBy(nullsLast()) { FACET_ORDER[it.facetField] })

    private fun List<SearchFacetCount>.toFacetValues(
        facetField: String,
        fylkeNames: Map<String, String>,
        hvdCategories: Set<String>,
        language: Language,
    ): List<SearchFacetValue> {
        val values =
            mapNotNull { (facetName, facetCount) ->
                if (isJunkFacetValue(facetField, facetName)) return@mapNotNull null
                SearchFacetValue(
                    name = facetName,
                    label =
                        when (facetField) {
                            "type" -> Labels.type(facetName, language)
                            "area" -> fylkeNames[facetName]
                            "nationalinitiative" -> NationalInitiatives.find(facetName)?.label(language)
                            else -> null
                        },
                    category =
                        if (facetField == "nationalinitiative" && facetName in hvdCategories) {
                            Labels.highValueDataset[language]
                        } else {
                            null
                        },
                    count = facetCount,
                )
            }

        return when (facetField) {
            "area", "organizations" -> values.sortedWith(compareBy(language.collator) { it.label ?: it.name })
            else -> {
                val order = facetValueOrder[facetField]
                if (order != null) values.sortedBy { order[it.name] ?: Int.MAX_VALUE } else values
            }
        }
    }

    private fun orderOf(vararg codes: String): Map<String, Int> = codes.withIndex().associate { (i, code) -> code to i }

    // Norwegian and English values share an index, so results from both Solr cores are ordered the same way.
    private val facetValueOrder: Map<String, Map<String, Int>> =
        mapOf(
            "type" to orderOf("dataset", "service", "series", "servicelayer", "software"),
            "theme" to Labels.orderIndex(Labels.themes),
            "dataaccess" to Labels.orderIndex(Labels.dataAccess),
            "DistributionProtocols" to Labels.orderIndex(Labels.distributionProtocols),
            "nationalinitiative" to
                NationalInitiatives.all
                    .withIndex()
                    .flatMap { (i, initiative) ->
                        (listOf(initiative.facetValue) + initiative.englishFacetValues).map { it to i }
                    }.toMap(),
        )

    private val namedAreas: Set<String> = Labels.namedAreas.flatMap { listOf(it.no, it.en) }.toSet()

    private fun isJunkFacetValue(
        facetField: String,
        value: String,
    ): Boolean =
        when (facetField) {
            "theme" -> value.startsWith("http")
            "area" -> value !in namedAreas && !value.matches(Regex("^0/\\d+$"))
            "DistributionProtocols" -> value !in facetValueOrder.getValue("DistributionProtocols")
            else -> false
        }

    private suspend fun SearchHit.toSearchResultItem(language: Language): SearchResultItem {
        val access = resolveAccess(dataaccess, otherconstraintsaccess, accessconstraint)

        val mapCapability = resolveMapCapability()

        val isThematicSeries = typename == "series_thematic"

        return SearchResultItem(
            uuid = uuid,
            title = title.orEmpty(),
            organization = organizationgroup ?: organization,
            typeTranslated = Labels.type(type, language),
            thumbnailUrl =
                thumbnailUrl?.takeUnless {
                    it.equals("https://editor.geonorge.no/thumbnails/undefined", ignoreCase = true)
                },
            downloadableSeriesMembers =
                if (isThematicSeries) {
                    emptyList()
                } else {
                    getSeriesMemberDetails(this).map { DownloadItem.fromRelatedServiceReference(it) }
                },
            distributionUrl = distributionUrl,
            distributionProtocol = distributionProtocol,
            getCapabilitiesUrl = distributionUrl,
            showMapLink = mapCapability.showMapLink,
            mapCapabilitiesUrl = mapCapability.mapCapabilitiesUrl,
            accessState = access.asAccessState(),
            hierarchyLevel = type,
            seriesType = typename,
            thematicSeriesDownloadItem = DownloadItem.fromThematicSeries(serie),
            fileDownloadUrl = distributions.firstUrlForProtocol("GEONORGE:FILEDOWNLOAD"),
        )
    }

    private data class AccessFlags(
        val isOpenData: Boolean,
        val isRestricted: Boolean,
        val isProtected: Boolean,
    )

    private fun AccessFlags.asAccessState(): String? =
        when {
            isRestricted -> "restricted"
            isProtected -> "protected"
            isOpenData -> "open"
            else -> null
        }

    private fun resolveAccess(
        dataAccess: String?,
        otherConstraintsAccess: String?,
        accessConstraint: String?,
    ): AccessFlags {
        val normalized =
            listOfNotNull(dataAccess, otherConstraintsAccess, accessConstraint)
                .joinToString(" ")
                .lowercase()
        val isRestricted =
            containsAny(normalized, "norge digitalt", "norway digital restricted", "inspire_directive_article13_1d")
        val isProtected = !isRestricted && containsAny(normalized, "beskyttet", "inspire_directive_article13_1b")
        val isOpenData =
            !isRestricted &&
                !isProtected &&
                containsAny(
                    normalized,
                    "åpne data",
                    "open data",
                    "no restrictions",
                    "nolimitations",
                    "no limitations",
                )
        return AccessFlags(
            isOpenData = isOpenData,
            isRestricted = isRestricted,
            isProtected = isProtected,
        )
    }

    private fun containsAny(
        value: String,
        vararg searchTerms: String,
    ): Boolean = searchTerms.any { term -> value.contains(term.lowercase()) }
}
