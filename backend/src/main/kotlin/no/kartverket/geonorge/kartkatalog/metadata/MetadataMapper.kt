package no.kartverket.geonorge.kartkatalog.metadata

import no.kartverket.geonorge.kartkatalog.i18n.Labels
import no.kartverket.geonorge.kartkatalog.i18n.Language
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.Contact
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.DistributionFormat
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.KeywordGroup
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.LegalConstraints
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.MetadataRecord
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.OnlineResource
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.ReferenceSystem
import no.kartverket.geonorge.kartkatalog.integrations.register.CodeList
import no.kartverket.geonorge.kartkatalog.metadata.models.AccessState
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductBoundingBox
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductConstraints
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductDataQualityMeasure
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductDistributionEntry
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductDistributionFormat
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductDistributionGroup
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductKeyword
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductMetadata
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductMetadataContact
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductQualitySpecification
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductReferenceSystem
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductValidityPeriod

class MetadataMapper(
    private val codeListTranslator: CodeListTranslator,
) {
    private data class ResourceContribution(
        val formatName: String,
        val resource: OnlineResource,
    )

    /**
     * Mapper en metadatapost til produktvisning på valgt språk. Engelske verdier brukes per felt
     * når de finnes, ellers faller feltet tilbake til norsk.
     */
    suspend fun toProductMetadata(
        record: MetadataRecord,
        language: Language = Language.DEFAULT,
    ): ProductMetadata {
        val accessState = resolveAccessState(record)
        val rawSpatialScope = mapRawSpatialScope(record)
        val spatialScope = rawSpatialScope?.let { Labels.spatialScope(it, language) }
        val collaborationKeywords = mapCollaborationKeywords(record)
        val hvdKeywords = mapHvdKeywords(record)
        return ProductMetadata(
            title = language.pick(record.title, record.englishTitle).orEmpty(),
            organization =
                language
                    .pick(record.metadataContact.organization, record.metadataContact.organizationEnglish)
                    .orEmpty(),
            hierarchyLevel = record.hierarchyLevel,
            seriesType = record.hierarchyLevelName,
            accessState = accessState,
            datePublished = record.dates.firstOrNull { it.type == "publication" }?.date,
            dateUpdated = record.dates.firstOrNull { it.type == "revision" }?.date,
            dateMetadataUpdated = record.dateStamp.takeIf { it.isNotBlank() },
            validityPeriod = mapValidityPeriod(record),
            geographicAreas =
                mapKeywords(record, language) {
                    it.type.equals("place", ignoreCase = true)
                }.mapNotNull { it.keywordValue },
            boundingBox =
                record.boundingBox?.let {
                    ProductBoundingBox(
                        westBoundLongitude = it.westBoundLongitude,
                        eastBoundLongitude = it.eastBoundLongitude,
                        southBoundLatitude = it.southBoundLatitude,
                        northBoundLatitude = it.northBoundLatitude,
                    )
                },
            cloudCoverPercentage = record.cloudCoverPercentage,
            maintenanceFrequency =
                codeListTranslator.translate(
                    CodeList.MAINTENANCE_FREQUENCY,
                    record.maintenanceFrequency,
                    language,
                ),
            spatialRepresentation =
                codeListTranslator.translate(
                    CodeList.SPATIAL_REPRESENTATIONS,
                    record.spatialRepresentationTypes.firstOrNull(),
                    language,
                ),
            spatialScope = spatialScope,
            resolutionScale = record.resolutionScale,
            keywordsTheme = mapThemeKeywords(record, language),
            nationalKeywords = mapNationalKeywords(record, language),
            nationalInitiatives = mapNationalInitiatives(collaborationKeywords, language),
            dokStatus = mapDokStatus(collaborationKeywords, rawSpatialScope, language),
            collaborationAndLaws = mapCollaboration(collaborationKeywords, language),
            datasetLanguage = mapLanguage(record.resourceLanguages.firstOrNull() ?: record.language, language),
            namespace = record.resourceIdentifierCodeSpace,
            datasetId = record.resourceIdentifierCode,
            isHighValueDataset = hvdKeywords.isNotEmpty(),
            distributionFormats =
                record.distributionInfo?.formats.orEmpty().map {
                    it.toProductDistributionFormat()
                },
            referenceSystems =
                mapReferenceSystems(record.referenceSystems, language),
            distributionGroups = mapDistributionGroups(record, language),
            thumbnailUrl = pickThumbnailUrl(record),
            fairStatusPercentFromMetadata = findFairPercent(record),
            abstractText = language.pick(record.abstract, record.englishAbstract),
            purpose = language.pick(record.purpose, record.englishPurpose),
            specificUsage = language.pick(record.specificUsage, record.englishSpecificUsage),
            supplementalDescription =
                language.pick(record.supplementalDescription, record.englishSupplementalDescription),
            helpUrl =
                record.findExtensionUrl("hjelp"),
            productPageUrl = record.findExtensionUrl("produktside")?.let(::withHttpsScheme),
            processHistory = language.pick(record.processHistory, record.englishProcessHistory),
            constraints = record.legalConstraints?.toProductConstraints(accessState, language),
            securityClassification =
                codeListTranslator.translate(
                    CodeList.CLASSIFICATION,
                    record.securityConstraints?.classification,
                    language,
                ),
            contactMetadata = record.metadataContact.toProductMetadataContact(),
            contactOwner =
                record.contacts
                    .firstOrNull { it.role.equals("owner", ignoreCase = true) }
                    ?.toProductMetadataContact(),
            contactPublisher =
                record.contacts
                    .firstOrNull { it.role.equals("publisher", ignoreCase = true) }
                    ?.toProductMetadataContact(),
            coverageData = getCoverageLinks(record.extensionResources),
            qualitySpecifications =
                record.qualitySpecifications.map {
                    ProductQualitySpecification(
                        title = it.title,
                        date = it.date,
                        dateType = it.dateType,
                        explanation = language.pick(it.explanation, it.explanationEnglish),
                        pass = it.pass,
                        specificationHref = it.specificationHref,
                        specificationIdentifier = it.specificationIdentifier,
                    )
                },
            dataQualityMeasures =
                record.dataQualityMeasures.map {
                    ProductDataQualityMeasure(
                        nameOfMeasure = it.nameOfMeasure,
                        measureDescription = it.measureDescription,
                        value = it.value,
                        valueUnit = it.valueUnit,
                    )
                },
        )
    }

    private fun mapValidityPeriod(record: MetadataRecord): ProductValidityPeriod? {
        val extent = record.temporalExtents.firstOrNull() ?: return null
        val from = extent.begin.takeUnless { it.isNullOrBlank() || it == "unknown" }
        val to = extent.end.takeUnless { it.isNullOrBlank() || it == "unknown" }
        return if (from == null && to == null) null else ProductValidityPeriod(from = from, to = to)
    }

    private suspend fun describeUseConstraints(
        useConstraints: String?,
        otherConstraintsLink: String?,
        language: Language,
    ): String? {
        val code = if (!otherConstraintsLink.isNullOrEmpty()) "license" else useConstraints
        return codeListTranslator.translate(CodeList.RESTRICTIONS, code, language)
    }

    private suspend fun mapThemeKeywords(
        record: MetadataRecord,
        language: Language,
    ): List<ProductKeyword> =
        record.keywordGroups
            .filter { it.type.equals("theme", ignoreCase = true) }
            .let { themeGroups ->
                val inspireCodeListItems =
                    if (themeGroups.any { it.isInspireTheme() }) {
                        codeListTranslator.getCodeListItems(CodeList.INSPIRE, language)
                    } else {
                        null
                    }

                themeGroups
                    .flatMap { group ->
                        group.keywords.map { keyword ->
                            ProductKeyword(
                                keywordValue =
                                    if (group.isInspireTheme()) {
                                        codeListTranslator
                                            .findItem(
                                                inspireCodeListItems,
                                                keyword.value,
                                            )?.label ?: language.pick(keyword.value, keyword.englishValue)
                                    } else {
                                        language.pick(keyword.value, keyword.englishValue)
                                    },
                                type = group.type,
                            )
                        }
                    }
            }

    private fun mapNationalKeywords(
        record: MetadataRecord,
        language: Language,
    ): List<ProductKeyword> =
        mapKeywords(record, language) {
            it.thesaurus.equals("Nasjonal tematisk inndeling (DOK-kategori)", ignoreCase = true)
        }

    private fun mapCollaborationKeywords(record: MetadataRecord): List<ProductKeyword> =
        mapKeywords(record) {
            it.thesaurusHref?.contains("samarbeid-og-lover", ignoreCase = true) == true
        }

    private fun mapHvdKeywords(record: MetadataRecord): List<ProductKeyword> =
        mapKeywords(record) {
            it.thesaurusHref?.contains("data.europa.eu/bna/", ignoreCase = true) == true
        }

    private fun mapNationalInitiatives(
        collaborationKeywords: List<ProductKeyword>,
        language: Language,
    ): List<String> {
        val matched =
            collaborationKeywords
                .mapNotNull { it.keywordValue?.let(NationalInitiatives::find) }
                .toSet()
        return NationalInitiatives.all
            .filter { it.showAsProductTag && it in matched }
            .map { it.label(language) }
    }

    private fun mapCollaboration(
        collaborationKeywords: List<ProductKeyword>,
        language: Language,
    ): List<String> =
        collaborationKeywords
            .mapNotNull { it.keywordValue?.takeIf(String::isNotBlank) }
            .map { NationalInitiatives.find(it)?.label(language) ?: it }
            .distinct()

    private fun mapLanguage(
        code: String?,
        language: Language,
    ): String? {
        val value = code?.takeIf { it.isNotBlank() } ?: return null
        return Labels.datasetLanguages[value.lowercase()]?.get(language) ?: value
    }

    private fun mapDokStatus(
        collaborationKeywords: List<ProductKeyword>,
        rawSpatialScope: String?,
        language: Language,
    ): String? {
        val isDok =
            collaborationKeywords.any {
                it.keywordValue.equals("Det offentlige kartgrunnlaget", ignoreCase = true)
            }
        return when {
            !isDok -> null
            rawSpatialScope.equals("Local", ignoreCase = true) -> Labels.localDokDataset[language]
            else -> Labels.dokDataset[language]
        }
    }

    private fun mapRawSpatialScope(record: MetadataRecord): String? =
        mapKeywords(record) {
            it.thesaurus?.equals("Spatial scope", ignoreCase = true) == true ||
                it.thesaurusHref?.contains("SpatialScope", ignoreCase = true) == true
        }.firstOrNull()?.keywordValue

    /** Rå (norske) nøkkelordverdier brukes til matching; [language] styrer kun visningsverdien. */
    private fun mapKeywords(
        record: MetadataRecord,
        language: Language = Language.NO,
        predicate: (KeywordGroup) -> Boolean,
    ): List<ProductKeyword> =
        record.keywordGroups
            .filter(predicate)
            .flatMap { group ->
                group.keywords.map { keyword ->
                    ProductKeyword(
                        keywordValue = language.pick(keyword.value, keyword.englishValue),
                        type = group.type,
                    )
                }
            }

    private fun KeywordGroup.isInspireTheme(): Boolean =
        thesaurusHref?.contains("inspire.ec.europa.eu/theme", ignoreCase = true) == true ||
            thesaurus?.contains("INSPIRE themes", ignoreCase = true) == true

    private suspend fun mapDistributionGroups(
        record: MetadataRecord,
        language: Language,
    ): List<ProductDistributionGroup> {
        val groups =
            record.distributionInfo
                ?.formats
                .orEmpty()
                .flatMap { format ->
                    format.onlineResources.map { resource ->
                        ResourceContribution(formatName = format.name, resource = resource)
                    }
                }.groupBy { it.resource.protocol?.takeIf(String::isNotBlank) }
        val distributionTypes =
            if (groups.keys.any { it != null }) {
                codeListTranslator.getCodeListItems(CodeList.DISTRIBUTION_TYPES, language)
            } else {
                null
            }
        return groups.map { (protocol, contributions) ->
            val distributionType = protocol?.let { codeListTranslator.findItem(distributionTypes, it) }
            ProductDistributionGroup(
                protocol = protocol,
                protocolName = distributionType?.label ?: protocol.orEmpty(),
                protocolDescription = distributionType?.description,
                entries = mapDistributionEntries(contributions, record.uuid),
                unitsOfDistribution =
                    contributions.firstNotNullOfOrNull {
                        language
                            .pick(it.resource.unitsOfDistribution, it.resource.englishUnitsOfDistribution)
                            ?.takeIf(String::isNotBlank)
                    },
            )
        }
    }

    private fun mapDistributionEntries(
        contributions: List<ResourceContribution>,
        uuid: String,
    ): List<ProductDistributionEntry> =
        contributions
            .mapNotNull { contribution ->
                contribution.resource.url.takeIf(String::isNotBlank)?.let { rawUrl ->
                    normalizeDistributionUrl(rawUrl, contribution.resource.protocol, uuid) to contribution.formatName
                }
            }.groupBy(
                keySelector = { it.first },
                valueTransform = { it.second },
            ).map { (url, formatNames) ->
                ProductDistributionEntry(
                    url = url,
                    formatNames = formatNames.distinct(),
                )
            }

    private fun normalizeDistributionUrl(
        url: String,
        protocol: String?,
        uuid: String,
    ): String =
        DistributionProtocols.appendUuidForGeonorgeDownload(
            url,
            protocol,
            uuid,
        )

    private fun DistributionFormat.toProductDistributionFormat() =
        ProductDistributionFormat(
            name = name,
            version = version,
        )

    private suspend fun mapReferenceSystems(
        referenceSystems: List<ReferenceSystem>,
        language: Language,
    ): List<ProductReferenceSystem> {
        if (referenceSystems.isEmpty()) return emptyList()
        val items = codeListTranslator.getCodeListItems(CodeList.COORDINATE_SYSTEMS, language)
        return referenceSystems.map { rs ->
            val item =
                codeListTranslator.findItem(items, rs.codeSpace)
                    ?: codeListTranslator.findItem(items, rs.code)
            ProductReferenceSystem(
                code = rs.code,
                codeSpace = rs.codeSpace,
                title = item?.label,
            )
        }
    }

    private fun Contact.toProductMetadataContact() =
        ProductMetadataContact(
            name = name,
            email = email,
            organization = organization,
            organizationEnglish = organizationEnglish,
        )

    private suspend fun LegalConstraints.toProductConstraints(
        accessState: AccessState?,
        language: Language,
    ) = ProductConstraints(
        accessConstraints = describeAccessConstraints(this.accessConstraints, accessState, language),
        useConstraints =
            describeUseConstraints(
                this.useConstraints,
                this.otherConstraintsLink,
                language,
            ),
        useLimitations =
            if (language.isEnglish &&
                englishUseLimitations.isNotEmpty()
            ) {
                englishUseLimitations
            } else {
                useLimitations
            },
        otherConstraintsLink = otherConstraintsLink,
        otherConstraintsLinkText = otherConstraintsLinkText,
        otherConstraintsAccess = otherConstraintsAccess,
    )

    private fun findFairPercent(record: MetadataRecord): Int? =
        record.dataQualityMeasures
            .firstOrNull { it.nameOfMeasure == "Prosentvis oppfyllelse av FAIR-prinsipper" }
            ?.value

    private fun pickThumbnailUrl(record: MetadataRecord): String? {
        fun pickFrom(prefix: String): String? {
            val matches =
                record.thumbnails.filter {
                    it.url.startsWith(prefix, ignoreCase = true)
                }
            return matches.firstOrNull { it.type.equals("medium", ignoreCase = true) }?.url
                ?: matches.firstOrNull()?.url
        }

        return pickFrom("https://editor.geonorge.no/thumbnails/")
            ?: pickFrom("https://editor.test.geonorge.no/thumbnails/")
    }
}
