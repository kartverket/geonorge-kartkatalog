package no.kartverket.geonorge.kartkatalog.metadata

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.runBlocking
import no.kartverket.geonorge.kartkatalog.i18n.Language
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.BoundingBox
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.Contact
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.DataQualityMeasure
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.DistributionFormat
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.DistributionInfo
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.Keyword
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.KeywordGroup
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.LegalConstraints
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.MetadataDate
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.MetadataRecord
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.OnlineResource
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.QualitySpecification
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.ReferenceSystem
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.TemporalExtent
import no.kartverket.geonorge.kartkatalog.integrations.register.RegisterClient
import no.kartverket.geonorge.kartkatalog.metadata.models.AccessState
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductValidityPeriod
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals

class MetadataMapperTest {
    private val registerBaseUrl = "https://test.example.com/register"

    @Test
    fun `maps open data access state and access constraints`() =
        runBlocking {
            val mapper =
                MetadataMapper(createTranslator(responseContent = """{"containeditems": []}"""))
            val record =
                minimalRecord(
                    legalConstraints =
                        LegalConstraints(
                            accessConstraints = "fallback",
                            otherConstraintsAccess = "åpne data",
                        ),
                )

            val mapped = mapper.toProductMetadata(record)

            assertEquals(AccessState.OPEN, mapped.accessState)
            assertEquals("Åpne data", mapped.constraints?.accessConstraints)
        }

    @Test
    fun `maps english values with per-field norwegian fallback`() =
        runBlocking {
            val requestedLanguages = mutableListOf<String?>()
            val engine =
                MockEngine { request ->
                    requestedLanguages += request.url.parameters["lang"]
                    respond(
                        content = """{"containeditems": [{"label": "Open licence", "codevalue": "license"}]}""",
                        headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                    )
                }
            val client = HttpClient(engine) { install(ContentNegotiation) { json() } }
            val mapper = MetadataMapper(CodeListTranslator(RegisterClient(client, registerBaseUrl)))
            val record =
                minimalRecord(
                    legalConstraints =
                        LegalConstraints(
                            otherConstraintsAccess = "åpne data",
                            otherConstraintsLink = "https://example.com/license",
                            useLimitations = listOf("Ingen begrensninger"),
                            englishUseLimitations = listOf("No limitations"),
                        ),
                    keywordGroups =
                        listOf(
                            KeywordGroup(
                                type = "place",
                                keywords = listOf(Keyword("Norge", "Norway"), Keyword("Svalbard")),
                            ),
                            KeywordGroup(
                                type = "theme",
                                thesaurusHref = "https://register.geonorge.no/metadata-kodelister/samarbeid-og-lover",
                                keywords = listOf(Keyword("Det offentlige kartgrunnlaget"), Keyword("geodataloven")),
                            ),
                            KeywordGroup(
                                type = "theme",
                                thesaurus = "Spatial scope",
                                keywords = listOf(Keyword("Local")),
                            ),
                        ),
                ).copy(
                    englishTitle = "Test dataset EN",
                    abstract = "Sammendrag",
                    englishAbstract = "Summary",
                    purpose = "Formål",
                    metadataContact =
                        Contact(role = "pointOfContact", organization = "Kartverket", organizationEnglish = "NMA"),
                    resourceLanguages = listOf("nob"),
                )

            val english = mapper.toProductMetadata(record, Language.EN)

            assertEquals("Test dataset EN", english.title)
            assertEquals("NMA", english.organization)
            assertEquals("Summary", english.abstractText)
            assertEquals("Formål", english.purpose)
            assertEquals(listOf("Norway", "Svalbard"), english.geographicAreas)
            assertEquals("Local", english.spatialScope)
            assertEquals("Local DOK dataset", english.dokStatus)
            assertEquals("Norwegian Bokmål", english.datasetLanguage)
            assertEquals(listOf("NSDI data", "Geodata Act"), english.collaborationAndLaws)
            assertEquals("Open data", english.constraints?.accessConstraints)
            assertEquals("Open licence", english.constraints?.useConstraints)
            assertEquals(listOf("No limitations"), english.constraints?.useLimitations)
            assertEquals(listOf("en"), requestedLanguages.distinct())

            val norwegian = mapper.toProductMetadata(record)

            assertEquals("Test dataset", norwegian.title)
            assertEquals(listOf("Norge", "Svalbard"), norwegian.geographicAreas)
            assertEquals("Lokal", norwegian.spatialScope)
            assertEquals("Lokalt DOK-datasett", norwegian.dokStatus)
            assertEquals("Åpne data", norwegian.constraints?.accessConstraints)
            assertEquals(listOf("Ingen begrensninger"), norwegian.constraints?.useLimitations)
        }

    @Test
    fun `maps time and place parameters`() =
        runBlocking {
            val mapper = MetadataMapper(createTranslator(responseContent = """{"containeditems": []}"""))
            val record =
                minimalRecord(
                    keywordGroups =
                        listOf(
                            KeywordGroup(
                                type = "place",
                                keywords = listOf(Keyword(value = "Norge"), Keyword(value = "Svalbard")),
                            ),
                        ),
                ).copy(
                    dates =
                        listOf(
                            MetadataDate(date = "2015-02-16", type = "publication"),
                            MetadataDate(date = "2020-01-01", type = "revision"),
                        ),
                    temporalExtents = listOf(TemporalExtent(begin = "2010-01-01", end = "unknown")),
                    boundingBox = BoundingBox(4.0, 31.0, 57.0, 71.0),
                    cloudCoverPercentage = 0.0,
                )

            val mapped = mapper.toProductMetadata(record)

            assertEquals("2015-02-16", mapped.datePublished)
            assertEquals("2020-01-01", mapped.dateUpdated)
            assertEquals("2024-01-01", mapped.dateMetadataUpdated)
            assertEquals(ProductValidityPeriod(from = "2010-01-01", to = null), mapped.validityPeriod)
            assertEquals(listOf("Norge", "Svalbard"), mapped.geographicAreas)
            assertEquals(71.0, mapped.boundingBox?.northBoundLatitude)
            assertEquals(0.0, mapped.cloudCoverPercentage)
        }

    @Test
    fun `maps use constraints through code list translator`() =
        runBlocking {
            val mapper =
                MetadataMapper(
                    createTranslator(
                        responseContent = """{"containeditems": [{"label": "Lisens", "codevalue": "license"}]}""",
                    ),
                )
            val record =
                minimalRecord(
                    legalConstraints =
                        LegalConstraints(
                            useConstraints = "ignored",
                            otherConstraintsLink = "https://example.com/license",
                        ),
                )

            val mapped = mapper.toProductMetadata(record)

            assertEquals("Lisens", mapped.constraints?.useConstraints)
        }

    @Test
    fun `groups distribution resources by actual protocol without swallowing other protocols`() =
        runBlocking {
            val mapper =
                MetadataMapper(createTranslator(responseContent = """{"containeditems": []}"""))
            val record =
                minimalRecord(
                    distributionInfo =
                        DistributionInfo(
                            formats =
                                listOf(
                                    DistributionFormat(
                                        name = "GML",
                                        version = "3.2",
                                        onlineResources =
                                            listOf(
                                                OnlineResource(
                                                    url = "https://example.com/download",
                                                    protocol = "WWW:DOWNLOAD-1.0-http--download",
                                                    unitsOfDistribution = "Kommune",
                                                ),
                                                OnlineResource(
                                                    url = "https://example.com/wfs",
                                                    protocol = "OGC:WFS",
                                                    unitsOfDistribution = "Kommune",
                                                ),
                                            ),
                                    ),
                                    DistributionFormat(
                                        name = "GeoJSON",
                                        onlineResources =
                                            listOf(
                                                OnlineResource(
                                                    url = "https://example.com/download",
                                                    protocol = "WWW:DOWNLOAD-1.0-http--download",
                                                    unitsOfDistribution = "Kommune",
                                                ),
                                                OnlineResource(
                                                    url = "https://example.com/wfs",
                                                    protocol = "OGC:WFS",
                                                    unitsOfDistribution = "Kommune",
                                                ),
                                            ),
                                    ),
                                ),
                        ),
                )

            val mapped = mapper.toProductMetadata(record)

            assertEquals(2, mapped.distributionGroups.size)

            val downloadGroup = mapped.distributionGroups.first { it.protocol == "WWW:DOWNLOAD-1.0-http--download" }
            assertEquals(1, downloadGroup.entries.size)
            assertEquals("https://example.com/download", downloadGroup.entries[0].url)
            assertContentEquals(listOf("GML", "GeoJSON"), downloadGroup.entries[0].formatNames)
            assertEquals("Kommune", downloadGroup.unitsOfDistribution)

            val wfsGroup = mapped.distributionGroups.first { it.protocol == "OGC:WFS" }
            assertEquals(1, wfsGroup.entries.size)
            assertEquals("https://example.com/wfs", wfsGroup.entries[0].url)
            assertContentEquals(listOf("GML", "GeoJSON"), wfsGroup.entries[0].formatNames)
        }

    @Test
    fun `translates multiple inspire theme keywords with a single register fetch`() =
        runBlocking {
            var requestCount = 0
            val mapper =
                MetadataMapper(
                    createTranslator(
                        responseContent =
                            """
                            {"containeditems": [
                              {"label": "Addresses", "codevalue": "addresses"},
                              {"label": "Transport networks", "codevalue": "transportnetworks"}
                            ]}
                            """.trimIndent(),
                        onRequest = { requestCount++ },
                    ),
                )
            val record =
                minimalRecord(
                    keywordGroups =
                        listOf(
                            KeywordGroup(
                                type = "theme",
                                thesaurus = "INSPIRE themes",
                                keywords =
                                    listOf(
                                        Keyword(value = "addresses"),
                                        Keyword(value = "transportnetworks"),
                                    ),
                            ),
                        ),
                )

            val mapped = mapper.toProductMetadata(record)

            assertContentEquals(
                listOf("Addresses", "Transport networks"),
                mapped.keywordsTheme.map { it.keywordValue },
            )
            assertEquals(1, requestCount)
        }

    @Test
    fun `maps quality specifications with localized explanation and data quality measures`() =
        runBlocking {
            val mapper = MetadataMapper(createTranslator(responseContent = """{"containeditems": []}"""))
            val record =
                minimalRecord(
                    qualitySpecifications =
                        listOf(
                            QualitySpecification(
                                title = "SOSI produktspesifikasjon",
                                date = "2022-12-14",
                                dateType = "publication",
                                explanation = "Dataene er i henhold til produktspesifikasjonen",
                                explanationEnglish = "The data is according to the product specification",
                                pass = true,
                                specificationIdentifier = "sosi",
                            ),
                            QualitySpecification(title = "Uten engelsk", explanation = "Kun norsk"),
                        ),
                    dataQualityMeasures =
                        listOf(
                            DataQualityMeasure(
                                nameOfMeasure = "Prosentvis oppfyllelse av FAIR-prinsipper",
                                measureDescription = "Beskrivelse",
                                value = 97,
                                valueUnit = "http://dd.eionet.europa.eu/vocabulary/eurostat/percent",
                            ),
                        ),
                )

            val norwegian = mapper.toProductMetadata(record, Language.NO)
            val english = mapper.toProductMetadata(record, Language.EN)

            assertEquals(
                "Dataene er i henhold til produktspesifikasjonen",
                norwegian.qualitySpecifications[0].explanation,
            )
            assertEquals(
                "The data is according to the product specification",
                english.qualitySpecifications[0].explanation,
            )
            assertEquals("Kun norsk", english.qualitySpecifications[1].explanation)
            assertEquals("sosi", english.qualitySpecifications[0].specificationIdentifier)
            assertEquals(true, english.qualitySpecifications[0].pass)
            assertEquals(97, english.dataQualityMeasures.single().value)
            assertEquals(97, english.fairStatusPercentFromMetadata)
        }

    @Test
    fun `maps reference systems to register title by link, falling back to code`() =
        runBlocking {
            val mapper =
                MetadataMapper(
                    createTranslator(
                        responseContent =
                            """
                            {"containeditems": [
                              {"label": "EUREF89 UTM33", "documentreference": "http://www.opengis.net/def/crs/EPSG/0/25833"}
                            ]}
                            """.trimIndent(),
                    ),
                )
            val record =
                minimalRecord(
                    referenceSystems =
                        listOf(
                            ReferenceSystem("EPSG:25833", "http://www.opengis.net/def/crs/EPSG/0/25833"),
                            ReferenceSystem("EPSG:9999", null),
                        ),
                )

            val mapped = mapper.toProductMetadata(record).referenceSystems

            assertEquals("EUREF89 UTM33", mapped[0].title)
            assertEquals(null, mapped[1].title)
            assertEquals("EPSG:9999", mapped[1].code)
        }

    @Test
    fun `maps collaboration keywords to labels and product tags`() =
        runBlocking {
            val mapper = MetadataMapper(createTranslator(responseContent = """{"containeditems": []}"""))
            val record =
                minimalRecord(
                    keywordGroups =
                        listOf(
                            KeywordGroup(
                                thesaurusHref = "https://register.geonorge.no/metadata-kodelister/samarbeid-og-lover",
                                keywords =
                                    listOf(
                                        Keyword(value = "arealplanerPBL"),
                                        Keyword(value = "Økologisk grunnkart"),
                                        Keyword(value = "Ukjent samarbeid"),
                                    ),
                            ),
                        ),
                )

            val mapped = mapper.toProductMetadata(record)

            assertEquals(
                listOf("Arealplaner underlagt PBL", "Økologisk grunnkart", "Ukjent samarbeid"),
                mapped.collaborationAndLaws,
            )
            assertEquals(listOf("Økologisk grunnkart"), mapped.nationalInitiatives)
        }

    private fun minimalRecord(
        referenceSystems: List<ReferenceSystem> = emptyList(),
        legalConstraints: LegalConstraints? = null,
        distributionInfo: DistributionInfo? = null,
        keywordGroups: List<KeywordGroup> = emptyList(),
        qualitySpecifications: List<QualitySpecification> = emptyList(),
        dataQualityMeasures: List<DataQualityMeasure> = emptyList(),
    ): MetadataRecord =
        MetadataRecord(
            uuid = "c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689",
            language = "nor",
            hierarchyLevel = "dataset",
            dateStamp = "2024-01-01",
            metadataContact = Contact(role = "pointOfContact", organization = "Kartverket"),
            title = "Test dataset",
            legalConstraints = legalConstraints,
            distributionInfo = distributionInfo,
            keywordGroups = keywordGroups,
            referenceSystems = referenceSystems,
            qualitySpecifications = qualitySpecifications,
            dataQualityMeasures = dataQualityMeasures,
        )

    private fun createTranslator(
        responseContent: String,
        responseStatus: HttpStatusCode = HttpStatusCode.OK,
        onRequest: () -> Unit = {},
    ): CodeListTranslator {
        val engine =
            MockEngine {
                onRequest()
                respond(
                    content = responseContent,
                    status = responseStatus,
                    headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                )
            }
        val client = HttpClient(engine) { install(ContentNegotiation) { json() } }
        val registerClient = RegisterClient(client, registerBaseUrl)
        return CodeListTranslator(registerClient)
    }
}
