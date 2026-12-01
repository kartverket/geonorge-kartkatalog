package no.kartverket.geonorge.kartkatalog.routes

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.engine.mock.toByteArray
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.request.forms.FormDataContent
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.routing.route
import io.ktor.server.routing.routing
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import no.kartverket.geonorge.kartkatalog.API_V1
import no.kartverket.geonorge.kartkatalog.config.configureHttp
import no.kartverket.geonorge.kartkatalog.config.configureSerialization
import no.kartverket.geonorge.kartkatalog.config.configureStatusPages
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.GeonetworkClient
import no.kartverket.geonorge.kartkatalog.integrations.met.MetClient
import no.kartverket.geonorge.kartkatalog.integrations.met.MetFallbackMetadataRecordSource
import no.kartverket.geonorge.kartkatalog.integrations.register.CodeList
import no.kartverket.geonorge.kartkatalog.integrations.register.RegisterClient
import no.kartverket.geonorge.kartkatalog.integrations.solr.SolrClient
import no.kartverket.geonorge.kartkatalog.metadata.CodeListTranslator
import no.kartverket.geonorge.kartkatalog.metadata.LinkedDistributionsService
import no.kartverket.geonorge.kartkatalog.metadata.MetadataMapper
import no.kartverket.geonorge.kartkatalog.metadata.MetadataService
import no.kartverket.geonorge.kartkatalog.metadata.metadataRoutes
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class MetadataRoutesTest {
    private val emptyGeonetworkXml =
        """<?xml version="1.0"?><csw:GetRecordByIdResponse xmlns:csw="http://www.opengis.net/cat/csw/2.0.2"/>"""
    private val responseXml =
        javaClass.classLoader
            .getResourceAsStream("response.xml")!!
            .readBytes()
            .toString(Charsets.UTF_8)
    private val responseXmlWithWms =
        responseXml
            .replace(
                "https://wfs.geonorge.no/skwms1/wfs.matrikkelen-bygningspunkt?service=WFS&amp;Request=GetCapabilities",
                "https://wms.geonorge.no/skwms1/wms.matrikkelen-bygningspunkt?service=WMS&amp;Request=GetCapabilities",
            ).replace(
                "<gco:CharacterString>OGC:WFS</gco:CharacterString>",
                "<gco:CharacterString>OGC:WMS</gco:CharacterString>",
            )

    private val solrJson =
        """
        {
          "responseHeader": {"status": 0, "QTime": 1},
          "response": {
            "numFound": 1,
            "start": 0,
            "docs": [{
              "uuid": "c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689",
              "title": "Solr title fallback",
              "organization": "Kartverket",
              "date_updated": "2024-09-17T12:00:00Z",
              "dataaccess": "open"
            }]
          }
        }
        """.trimIndent()

    private val serviceSolrJson =
        """
        {
          "responseHeader": {"status": 0, "QTime": 1},
          "response": {
            "numFound": 1, "start": 0,
            "docs": [{
              "uuid": "c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689",
              "title": "Test-tjeneste",
              "type": "service",
              "servicedataset": ["11111111-1111-1111-1111-111111111111|Datasett||dataset|Org||GEONORGE:DOWNLOAD|https://example.com|Tema"],
              "servicelayers": ["22222222-2222-2222-2222-222222222222|Lag|c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689|service|Org|Lag|OGC:WMS|https://example.com|Tema"]
            }]
          }
        }
        """.trimIndent()

    private val datasetWithViewServiceSolrJson =
        """
        {
          "responseHeader": {"status": 0, "QTime": 1},
          "response": {
            "numFound": 1, "start": 0,
            "docs": [{
              "uuid": "c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689",
              "title": "Test-datasett",
              "type": "dataset",
              "datasetservice": ["666e4559-60bf-4a1d-9e72-c43502a9a58b|Administrative enheter WMS||service|Org||OGC:WMS|https://example.com|Tema"]
            }]
          }
        }
        """.trimIndent()

    private val servicelayerSolrJson =
        """
        {
          "responseHeader": {"status": 0, "QTime": 1},
          "response": {
            "numFound": 1, "start": 0,
            "docs": [{
              "uuid": "c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689",
              "title": "Test-tjenestelag",
              "type": "servicelayer",
              "servicedataset": ["11111111-1111-1111-1111-111111111111|Datasett||dataset|Org||GEONORGE:DOWNLOAD|https://example.com|Tema"],
              "parentidentifier": "33333333-3333-3333-3333-333333333333"
            }]
          }
        }
        """.trimIndent()

    private val softwareSolrJson =
        """
        {
          "responseHeader": {"status": 0, "QTime": 1},
          "response": {
            "numFound": 1, "start": 0,
            "docs": [{
              "uuid": "c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689",
              "title": "Test-applikasjon",
              "type": "software"
            }]
          }
        }
        """.trimIndent()

    private val emptySolrJson =
        """{"responseHeader": {"status": 0, "QTime": 1}, "response": {"numFound": 0, "start": 0, "docs": []}}"""

    private val geonetworkBaseUrl = "https://test.example.com/geonetwork"
    private val registerBaseUrl = "https://test.example.com/register"

    private fun createMetadataService(
        xml: String,
        solrDocJson: String = solrJson,
        solrFails: Boolean = false,
        metXml: String = emptyGeonetworkXml,
        relatedSolrJson: String = emptySolrJson,
        metStatus: HttpStatusCode = HttpStatusCode.OK,
    ): Pair<MetadataService, LinkedDistributionsService> {
        val client =
            HttpClient(
                MockEngine { request ->
                    when {
                        request.url.host == "met.example.test" -> {
                            respond(content = metXml, status = metStatus)
                        }

                        request.url.encodedPath.endsWith("/srv/nor/csw") -> {
                            respond(
                                content = xml.withFileIdentifierFrom(request.body.toByteArray().decodeToString()),
                                status = HttpStatusCode.OK,
                                headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Xml.toString()),
                            )
                        }

                        request.url.encodedPath == "/api/kodelister/${CodeList.MAINTENANCE_FREQUENCY.systemId}" -> {
                            respond(
                                content = """{"containeditems": [{"label": "Continual", "codevalue": "continual"}]}""",
                                status = HttpStatusCode.OK,
                                headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                            )
                        }

                        request.url.encodedPath == "/api/kodelister/${CodeList.SPATIAL_REPRESENTATIONS.systemId}" -> {
                            respond(
                                content = """{"containeditems": [{"label": "Vector", "codevalue": "vector"}]}""",
                                status = HttpStatusCode.OK,
                                headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                            )
                        }

                        request.url.encodedPath.contains("/api/produktspesifikasjoner/") -> {
                            respond(
                                content =
                                    """{"id": "https://register.geonorge.no/register/versjoner/produktspesifikasjoner/kartverket/matrikkelen-bygningspunkt",
                                    |"label": "SOSI produktspesifikasjon: Matrikkelen - Bygningspunkt",
                                    |"status": "Gyldig",
                                    |"dateSubmitted": "2022-12-14T00:00:00",
                                    |"GMLApplicationSchema": "https://example.com/matrikkelen-bygningspunkt.gml",
                                    |"ApplicationSchema": "https://example.com/matrikkelen-bygningspunkt.uml",
                                    |"documentreference": "https://example.com/matrikkelen-bygningspunkt.pdf"}
                                    """.trimMargin(),
                                status = HttpStatusCode.OK,
                                headers =
                                    headersOf(
                                        HttpHeaders.ContentType,
                                        ContentType.Application.Json.toString(),
                                    ),
                            )
                        }

                        request.url.encodedPath == "/solr/metadata_all/select" -> {
                            val isBulkLookup =
                                (request.body as FormDataContent).formData["q"]?.matches(Regex("""uuid:\([^)]*\)""")) ==
                                    true
                            if (solrFails) {
                                respond(content = "", status = HttpStatusCode.ServiceUnavailable)
                            } else {
                                respond(
                                    content = if (isBulkLookup) relatedSolrJson else solrDocJson,
                                    status = HttpStatusCode.OK,
                                    headers =
                                        headersOf(
                                            HttpHeaders.ContentType,
                                            ContentType.Application.Json.toString(),
                                        ),
                                )
                            }
                        }

                        request.url.encodedPath == "/solr/applications/select" -> {
                            respond(
                                content =
                                    """{"responseHeader": {"status": 0, "QTime": 1},
                                    |"response": {"numFound": 0, "start": 0, "docs": []}}
                                    """.trimMargin(),
                                status = HttpStatusCode.OK,
                                headers =
                                    headersOf(
                                        HttpHeaders.ContentType,
                                        ContentType.Application.Json.toString(),
                                    ),
                            )
                        }

                        else -> {
                            respond("{}", status = HttpStatusCode.NotFound)
                        }
                    }
                },
            ) {
                install(ContentNegotiation) {
                    json()
                }
            }

        val registerClient = RegisterClient(client, registerBaseUrl)
        val codeListTranslator = CodeListTranslator(registerClient)
        val metadataMapper = MetadataMapper(codeListTranslator)

        val metadataService =
            MetadataService(
                MetFallbackMetadataRecordSource(
                    GeonetworkClient(client, geonetworkBaseUrl),
                    MetClient(client, "https://met.example.test/?"),
                ),
                metadataMapper,
                registerClient,
            )
        val linkedDistributionsService =
            LinkedDistributionsService(
                SolrClient(client, "https://solr.example.test"),
                GeonetworkClient(client, geonetworkBaseUrl),
                MetClient(client, "https://met.example.test/?"),
            )

        return metadataService to linkedDistributionsService
    }

    private fun testApp(
        metadataService: MetadataService,
        linkedDistributionsService: LinkedDistributionsService,
        block: suspend io.ktor.server.testing.ApplicationTestBuilder.() -> Unit,
    ) = testApplication {
        application {
            configureHttp()
            configureSerialization()
            configureStatusPages()
            routing { route(API_V1) { metadataRoutes(metadataService, linkedDistributionsService) } }
        }
        block()
    }

    @Test
    fun `returns 200 with dataset metadata for valid uuid`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(responseXml)
        testApp(metadataService, linkedDistributionsService) {
            val response =
                client.get("/api/v1/metadata/c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689")

            assertEquals(HttpStatusCode.OK, response.status)
            assertContains(response.bodyAsText(), "Matrikkelen - Bygningspunkt WFS")
        }
    }

    @Test
    fun `returns distribution entries in metadata response`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(responseXml)

        testApp(metadataService, linkedDistributionsService) {
            val response =
                client.get("/api/v1/metadata/c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689")

            assertEquals(HttpStatusCode.OK, response.status)
            val body = response.bodyAsText()
            assertContains(body, "\"protocol\":\"OGC:WFS\"")
            assertContains(body, "\"entries\":[")
            assertContains(body, "\"formatNames\":[\"GML\"]")
        }
    }

    @Test
    fun `returns 404 when record not found for metadata`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(emptyGeonetworkXml)

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/00000000-0000-0000-0000-000000000000")
            assertEquals(HttpStatusCode.NotFound, response.status)
            assertContains(response.bodyAsText(), "error")
        }
    }

    @Test
    fun `returns MET metadata for no_met uuid missing from our GeoNetwork`() {
        val metXml = javaClass.classLoader.getResource("met-response.xml")!!.readText()
        val (metadataService, linkedDistributionsService) =
            createMetadataService(emptyGeonetworkXml, metXml = metXml)

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/no.met:8d0d15d7-aba6-46fa-93cd-d0322cab7252")

            assertEquals(HttpStatusCode.OK, response.status)
            assertContains(response.bodyAsText(), "\"organization\":\"Meteorologisk institutt\"")
        }
    }

    @Test
    fun `returns MET metadata for a record with an empty contact`() {
        val metXml = javaClass.classLoader.getResource("met-empty-contact-response.xml")!!.readText()
        val (metadataService, linkedDistributionsService) =
            createMetadataService(emptyGeonetworkXml, metXml = metXml)

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/no.met:9fbe6a04-279c-46b8-a582-bb08f4b11794")

            assertEquals(HttpStatusCode.OK, response.status)
            assertContains(response.bodyAsText(), "Data fra norske værstasjoner")
        }
    }

    @Test
    fun `returns 404 for non-uuid id that is not found`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(emptyGeonetworkXml)

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/not-a-uuid")

            assertEquals(HttpStatusCode.NotFound, response.status)
            assertContains(response.bodyAsText(), "error")
        }
    }

    @Test
    fun `returns 400 when id is blank`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(responseXml)

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/%20")

            assertEquals(HttpStatusCode.BadRequest, response.status)
            assertContains(response.bodyAsText(), "error")
        }
    }

    @Test
    fun `returns 200 with linked distributions for valid uuid`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(responseXml)

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689/linked-distributions")

            assertEquals(HttpStatusCode.OK, response.status)
            assertContains(response.bodyAsText(), "applications")
            assertContains(response.bodyAsText(), "viewServices")
            assertContains(response.bodyAsText(), "downloadServices")
        }
    }

    @Test
    fun `returns 200 with product specification for valid uuid`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(responseXml)

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689/produktspesifikasjon")
            val body = response.bodyAsText()

            assertEquals(HttpStatusCode.OK, response.status)
            assertContains(body, "SOSI produktspesifikasjon")
            assertContains(body, "gmlApplicationSchema")
            assertContains(body, "applicationSchema")
            assertContains(body, "documentreference")
        }
    }

    @Test
    fun `returns WMS capabilities url for linked view service`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(responseXmlWithWms, solrDocJson = datasetWithViewServiceSolrJson)

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689/linked-distributions")
            val body = response.bodyAsText()

            assertEquals(HttpStatusCode.OK, response.status)
            assertContains(body, "\"viewServices\"")
            assertContains(
                body,
                "\"distributionProtocol\":\"OGC:WMS\"",
            )
            assertContains(
                body,
                "\"getCapabilitiesUrl\":\"https://wms.geonorge.no/skwms1/" +
                    "wms.matrikkelen-bygningspunkt?service=WMS&Request=GetCapabilities\"",
            )
        }
    }

    @Test
    fun `negotiates english for metadata and linked distributions`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(responseXmlWithWms, solrDocJson = datasetWithViewServiceSolrJson)

        testApp(metadataService, linkedDistributionsService) {
            val english = client.get("/api/v1/metadata/c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689?lang=en")
            assertEquals(HttpStatusCode.OK, english.status)
            assertEquals("en", english.headers[HttpHeaders.ContentLanguage])
            assertContains(
                english.headers
                    .getAll(HttpHeaders.Vary)
                    .orEmpty()
                    .joinToString(),
                "Accept-Language",
            )
            assertContains(english.headers[HttpHeaders.SetCookie].orEmpty(), "_culture=en")
            assertContains(english.bodyAsText(), "\"organization\":\"Norwegian Mapping Authority\"")

            val norwegian =
                client.get("/api/v1/metadata/c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689?lang=invalid") {
                    headers.append(HttpHeaders.Cookie, "_culture=no")
                    headers.append(HttpHeaders.AcceptLanguage, "en")
                }
            assertEquals("no", norwegian.headers[HttpHeaders.ContentLanguage])
            assertContains(norwegian.bodyAsText(), "\"organization\":\"Kartverket\"")

            val linked =
                client.get("/api/v1/metadata/c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689/linked-distributions") {
                    headers.append(HttpHeaders.AcceptLanguage, "en-GB")
                }
            assertEquals(HttpStatusCode.OK, linked.status)
            assertEquals("en", linked.headers[HttpHeaders.ContentLanguage])
            assertContains(linked.bodyAsText(), "\"organization\":\"Norwegian Mapping Authority\"")
        }
    }

    @Test
    fun `returns 400 for linked-distributions when id is blank`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(responseXml)

        testApp(metadataService, linkedDistributionsService) {
            val response =
                client.get("/api/v1/metadata/%20/linked-distributions")

            assertEquals(HttpStatusCode.BadRequest, response.status)
            assertContains(response.bodyAsText(), "error")
        }
    }

    private val timeSeriesSolrJson =
        """
        {
          "responseHeader": {"status": 0, "QTime": 1},
          "response": {
            "numFound": 1, "start": 0,
            "docs": [{
              "uuid": "no.met:9fbe6a04-279c-46b8-a582-bb08f4b11794",
              "title": "Data fra norske værstasjoner",
              "type": "series",
              "typename": "series_time",
              "seriedatasets": ["11111111-1111-1111-1111-111111111111|Fra Solr||dataset|Org||GEONORGE:DOWNLOAD|https://example.com|Tema"]
            }]
          }
        }
        """.trimIndent()

    private fun seriesMembers(body: String) =
        Json
            .parseToJsonElement(body)
            .jsonObject["seriesMembers"]!!
            .jsonArray
            .map { it.jsonObject }

    @Test
    fun `returns time series members from MET instead of Solr seriedatasets`() {
        val metXml = javaClass.getResource("/met-time-series-response.xml")!!.readText()
        val (metadataService, linkedDistributionsService) =
            createMetadataService(responseXml, solrDocJson = timeSeriesSolrJson, metXml = metXml)

        testApp(metadataService, linkedDistributionsService) {
            val response =
                client.get(
                    "/api/v1/metadata/no.met:9fbe6a04-279c-46b8-a582-bb08f4b11794/linked-distributions",
                )

            assertEquals(HttpStatusCode.OK, response.status)
            val members = seriesMembers(response.bodyAsText())
            assertEquals(
                listOf("no.met:86f6c695-306d-4fc9-830b-777133f70834", "no.met:5346feff-0ffa-45dd-9f62-3059a1723631"),
                members.map { it["uuid"]!!.jsonPrimitive.content },
            )
            val first = members.first()
            assertTrue(first["title"]!!.jsonPrimitive.content.endsWith(" 26.10.2024 00:00"))
            assertEquals("Meteorologisk institutt", first["organization"]!!.jsonPrimitive.content)
            assertEquals("OPENDAP:OPENDAP", first["distributionProtocol"]!!.jsonPrimitive.content)
            assertEquals(
                "https://thredds.met.no/thredds/dodsC/met.no/observations/surface/60810/110/" +
                    "lebergsfjellet_precipitation_amount.nc.html",
                first["distributionUrl"]!!.jsonPrimitive.content,
            )
        }
    }

    @Test
    fun `does not ask MET for time series without MET uuid`() {
        val metXml = javaClass.getResource("/met-time-series-response.xml")!!.readText()
        val (metadataService, linkedDistributionsService) =
            createMetadataService(
                responseXml,
                solrDocJson =
                    timeSeriesSolrJson
                        .replace("no.met:9fbe6a04", "9fbe6a04")
                        .replace(Regex(""""seriedatasets": \[.*]"""), """"seriedatasets": []"""),
                metXml = metXml,
            )

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/9fbe6a04-279c-46b8-a582-bb08f4b11794/linked-distributions")

            assertEquals(HttpStatusCode.OK, response.status)
            assertEquals(emptyList(), seriesMembers(response.bodyAsText()))
        }
    }

    @Test
    fun `returns empty time series members when MET fails`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(
                responseXml,
                solrDocJson = timeSeriesSolrJson,
                metStatus = HttpStatusCode.ServiceUnavailable,
            )

        testApp(metadataService, linkedDistributionsService) {
            val response =
                client.get(
                    "/api/v1/metadata/no.met:9fbe6a04-279c-46b8-a582-bb08f4b11794/linked-distributions",
                )

            assertEquals(HttpStatusCode.OK, response.status)
            assertEquals(emptyList(), seriesMembers(response.bodyAsText()))
        }
    }

    @Test
    fun `returns relatedDatasets and serviceLayers for a service`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(responseXml, solrDocJson = serviceSolrJson)

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689/linked-distributions")

            assertEquals(HttpStatusCode.OK, response.status)
            assertContains(response.bodyAsText(), "relatedDatasets")
            assertContains(response.bodyAsText(), "serviceLayers")
        }
    }

    @Test
    fun `returns relatedDatasets and parentService for a servicelayer`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(responseXml, solrDocJson = servicelayerSolrJson)

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689/linked-distributions")

            assertEquals(HttpStatusCode.OK, response.status)
            assertContains(response.bodyAsText(), "relatedDatasets")
            assertContains(response.bodyAsText(), "parentService")
        }
    }

    @Test
    fun `returns relatedDatasets for software`() {
        val relatedUuid = "11111111-1111-1111-1111-111111111111"
        // The related dataset has several links and none of them is GEONORGE:DOWNLOAD
        val softwareXml =
            responseXml
                .replace(
                    "</gmd:MD_DigitalTransferOptions>",
                    """
                    <gmd:onLine>
                        <gmd:CI_OnlineResource>
                            <gmd:linkage><gmd:URL>https://example.com/atom</gmd:URL></gmd:linkage>
                            <gmd:protocol><gco:CharacterString>W3C:AtomFeed</gco:CharacterString></gmd:protocol>
                        </gmd:CI_OnlineResource>
                    </gmd:onLine>
                    </gmd:MD_DigitalTransferOptions>
                    """.trimIndent(),
                ).replace(
                    "</srv:SV_ServiceIdentification>",
                    """
                    <gmd:aggregationInfo>
                        <gmd:MD_AggregateInformation>
                            <gmd:aggregateDataSetIdentifier>
                                <gmd:MD_Identifier>
                                    <gmd:code><gco:CharacterString>$relatedUuid</gco:CharacterString></gmd:code>
                                </gmd:MD_Identifier>
                            </gmd:aggregateDataSetIdentifier>
                        </gmd:MD_AggregateInformation>
                    </gmd:aggregationInfo>
                    </srv:SV_ServiceIdentification>
                    """.trimIndent(),
                )
        val relatedSolrJson =
            """{"responseHeader": {"status": 0, "QTime": 1}, "response": {"numFound": 1, "start": 0,
               "docs": [{"uuid": "$relatedUuid", "type": "dataset", "distribution_protocol": "W3C:AtomFeed"}]}}"""
        val (metadataService, linkedDistributionsService) =
            createMetadataService(softwareXml, solrDocJson = softwareSolrJson, relatedSolrJson = relatedSolrJson)

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689/linked-distributions")

            assertEquals(HttpStatusCode.OK, response.status)
            val relatedDataset =
                Json
                    .parseToJsonElement(response.bodyAsText())
                    .jsonObject["relatedDatasets"]!!
                    .jsonArray
                    .single()
                    .jsonObject
            assertEquals(relatedUuid, relatedDataset["uuid"]?.jsonPrimitive?.content)
            assertEquals("W3C:AtomFeed", relatedDataset["distributionProtocol"]?.jsonPrimitive?.content)
            assertEquals("https://example.com/atom", relatedDataset["distributionUrl"]?.jsonPrimitive?.content)
        }
    }

    @Test
    fun `returns 502 when Solr is unavailable`() {
        val (metadataService, linkedDistributionsService) =
            createMetadataService(responseXml, solrFails = true)

        testApp(metadataService, linkedDistributionsService) {
            val response = client.get("/api/v1/metadata/c750a3f5-1cb8-46aa-a5eb-e13ee0cb9689/linked-distributions")

            assertEquals(HttpStatusCode.BadGateway, response.status)
            assertContains(response.bodyAsText(), "Upstream Solr error")
        }
    }

    // GeoNetwork returns the record that was asked for, so the fixture's fileIdentifier follows the requested csw:Id.
    private fun String.withFileIdentifierFrom(cswRequest: String): String {
        val requestedUuid = Regex("<csw:Id>([^<]*)</csw:Id>").find(cswRequest)?.groupValues?.get(1) ?: return this
        return replaceFirst(
            Regex("(<gmd:fileIdentifier>\\s*<gco:CharacterString>)[^<]*"),
            "$1$requestedUuid",
        )
    }
}
