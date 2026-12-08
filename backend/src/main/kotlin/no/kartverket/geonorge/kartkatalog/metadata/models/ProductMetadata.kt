package no.kartverket.geonorge.kartkatalog.metadata.models

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class ProductMetadata(
    val title: String,
    val organization: String? = null,
    val hierarchyLevel: String,
    val seriesType: String? = null,
    val accessState: AccessState? = null,
    val datePublished: String? = null,
    val dateUpdated: String? = null,
    val dateMetadataUpdated: String? = null,
    val validityPeriod: ProductValidityPeriod? = null,
    val geographicAreas: List<String> = emptyList(),
    val boundingBox: ProductBoundingBox? = null,
    val cloudCoverPercentage: Double? = null,
    val maintenanceFrequency: String? = null,
    val spatialRepresentation: String? = null,
    val spatialScope: String? = null,
    val resolutionScale: String? = null,
    val keywordsTheme: List<ProductKeyword> = emptyList(),
    val nationalKeywords: List<ProductKeyword> = emptyList(),
    val nationalInitiatives: List<String> = emptyList(),
    val dokStatus: String? = null,
    val collaborationAndLaws: List<String> = emptyList(),
    val datasetLanguage: String? = null,
    val namespace: String? = null,
    val datasetId: String? = null,
    val isHighValueDataset: Boolean = false,
    val distributionFormats: List<ProductDistributionFormat> = emptyList(),
    val thumbnailUrl: String? = null,
    val fairStatusPercentFromMetadata: Int? = null,
    val abstractText: String? = null,
    val purpose: String? = null,
    val specificUsage: String? = null,
    val supplementalDescription: String? = null,
    val helpUrl: String? = null,
    val productPageUrl: String? = null,
    val processHistory: String? = null,
    val constraints: ProductConstraints? = null,
    val securityClassification: String? = null,
    val contactMetadata: ProductMetadataContact? = null,
    val contactOwner: ProductMetadataContact? = null,
    val contactPublisher: ProductMetadataContact? = null,
    val referenceSystems: List<ProductReferenceSystem> = emptyList(),
    val distributionGroups: List<ProductDistributionGroup> = emptyList(),
    val coverageData: CoverageData? = null,
    val qualitySpecifications: List<ProductQualitySpecification> = emptyList(),
    val dataQualityMeasures: List<ProductDataQualityMeasure> = emptyList(),
)

@Serializable
data class ProductQualitySpecification(
    val title: String,
    val date: String? = null,
    val dateType: String? = null,
    val explanation: String? = null,
    val pass: Boolean? = null,
    val specificationHref: String? = null,
    val specificationIdentifier: String? = null,
)

@Serializable
data class ProductDataQualityMeasure(
    val nameOfMeasure: String? = null,
    val measureDescription: String? = null,
    val value: Int? = null,
    val valueUnit: String? = null,
)

@Serializable
data class ProductValidityPeriod(
    val from: String? = null,
    val to: String? = null,
)

@Serializable
data class ProductBoundingBox(
    val westBoundLongitude: Double,
    val eastBoundLongitude: Double,
    val southBoundLatitude: Double,
    val northBoundLatitude: Double,
)

@Serializable
data class CoverageData(
    // dekningskart
    val coverageData: CoverageDataSource? = null,
    // dekningsoversikt
    val coverageOverviewData: CoverageDataSource? = null,
    // fullstendighetsdekningskart
    val completenessCoverageData: CoverageDataSource? = null,
)

@Serializable
data class CoverageDataSource(
    val url: String? = null,
    val type: CoverageDataType? = null,
    val layers: String? = null,
)

@Serializable
enum class CoverageDataType {
    WMS,
    GEOJSON,
}

@Serializable
enum class AccessState {
    @SerialName("restricted")
    RESTRICTED,

    @SerialName("open")
    OPEN,

    @SerialName("protected")
    PROTECTED,
}

@Serializable
data class ProductDistributionFormat(
    val name: String? = null,
    val version: String? = null,
)

@Serializable
data class ProductKeyword(
    val keywordValue: String? = null,
    val type: String? = null,
)

@Serializable
data class ProductMetadataContact(
    var email: String? = null,
    var name: String? = null,
    var organization: String? = null,
    var organizationEnglish: String? = null,
)

@Serializable
data class ProductReferenceSystem(
    val code: String? = null,
    val codeSpace: String? = null,
    val title: String? = null,
)

@Serializable
data class ProductDistributionGroup(
    val protocol: String? = null,
    val protocolName: String? = null,
    val protocolDescription: String? = null,
    val entries: List<ProductDistributionEntry> = emptyList(),
    val unitsOfDistribution: String? = null,
)

@Serializable
data class ProductDistributionEntry(
    val url: String,
    val formatNames: List<String> = emptyList(),
)

@Serializable
data class ProductConstraints(
    val accessConstraints: String? = null,
    val useConstraints: String? = null,
    val useLimitations: List<String> = emptyList(),
    val otherConstraintsLink: String? = null,
    val otherConstraintsLinkText: String? = null,
    val otherConstraintsAccess: String? = null,
)
