package no.kartverket.geonorge.kartkatalog.legacy

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.request.forms.FormDataContent
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.server.routing.route
import io.ktor.server.routing.routing
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import no.kartverket.geonorge.kartkatalog.API_V1
import no.kartverket.geonorge.kartkatalog.config.configureSerialization
import no.kartverket.geonorge.kartkatalog.config.configureStatusPages
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.GeonetworkClient
import no.kartverket.geonorge.kartkatalog.integrations.register.RegisterClient
import no.kartverket.geonorge.kartkatalog.integrations.solr.SolrClient
import no.kartverket.geonorge.kartkatalog.metadata.AreaResolver
import no.kartverket.geonorge.kartkatalog.metadata.CodeListTranslator
import no.kartverket.geonorge.kartkatalog.metadata.HvdResolver
import no.kartverket.geonorge.kartkatalog.search.SearchEngine
import no.kartverket.geonorge.kartkatalog.search.SearchService
import no.kartverket.geonorge.kartkatalog.search.searchRoutes
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

class LegacySearchRoutesTest {
    private fun legacyService(
        upstream: HttpClient,
        engine: SearchEngine,
        register: RegisterClient,
        kartkatalogUrl: String,
        norgeskartUrl: String = "",
    ) = LegacyService(
        engine,
        register,
        GeonetworkClient(upstream, "https://geonetwork.example.test"),
        SolrClient(upstream, "https://solr.example.test"),
        CodeListTranslator(register),
        kartkatalogUrl,
        norgeskartUrl,
    )

    private val paths = CopyOnWriteArrayList<String>()
    private val searchForms = CopyOnWriteArrayList<String>()

    private val solrResponse =
        """
        {
          "responseHeader":{"status":0,"QTime":1},
          "response":{"numFound":1,"start":0,"docs":[{
            "uuid":"test-uuid","title":"Kart; \"test\"","type":"dataset","theme":"Natur",
            "organizationgroup":"Kartverket","organizations":["Kartverket"],
            "distribution_url":"https://example.test/metadata",
            "distribution_protocol":"WWW:DOWNLOAD","dataaccess":"Åpne data",
            "spatialscope":["Nasjonal"],"date_updated":"2026-07-01T22:00:00Z"
          }]},
          "facet_counts":{"facet_fields":{
            "type":["dataset",1],
            "area":["Norge",1,"0/03",1,"0/03/0301",1]
          }}
        }
        """.trimIndent()

    private fun upstream(
        solrError: Boolean = false,
        registerError: (String) -> Boolean = { false },
        solrBody: String = solrResponse,
    ): HttpClient =
        HttpClient(
            MockEngine { request ->
                val path = request.url.encodedPath
                paths += path
                val isSolr = path.startsWith("/solr/")
                if (isSolr) searchForms += (request.body as FormDataContent).formData.toString()
                val body =
                    when {
                        isSolr -> solrBody
                        path.endsWith(
                            "fylkesnummer",
                        ) -> """{"containeditems":[{"label":"Oslo","codevalue":"03","status":"Gyldig"}]}"""
                        path.endsWith(
                            "kommunenummer",
                        ) -> """{"containeditems":[{"label":"Oslo","codevalue":"0301","status":"Gyldig"}]}"""
                        else -> """{"containeditems":[]}"""
                    }
                val status =
                    when {
                        isSolr && solrError -> HttpStatusCode.InternalServerError
                        !isSolr && registerError(path) -> HttpStatusCode.InternalServerError
                        else -> HttpStatusCode.OK
                    }
                respond(
                    body,
                    status,
                    headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                )
            },
        )

    private fun areaNames(body: String): Pair<String, String> {
        val facets =
            Json
                .parseToJsonElement(body)
                .jsonObject
                .getValue("Facets")
                .jsonArray
        val area =
            facets
                .first { it.jsonObject["Name"]?.jsonPrimitive?.content == "area" }
                .jsonObject
        val county =
            area
                .getValue("FacetResults")
                .jsonArray
                .last()
                .jsonObject
        val municipality =
            county
                .getValue("FacetResults")
                .jsonArray
                .single()
                .jsonObject
        val countyName = county.getValue("NameTranslated").jsonPrimitive.content
        val municipalityName = municipality.getValue("NameTranslated").jsonPrimitive.content
        return countyName to municipalityName
    }

    @Test
    fun `returns PascalCase metadata and hierarchical area facets without changing modern search`() =
        testApplication {
            val upstream = upstream()
            application {
                configureSerialization()
                val solr = SolrClient(upstream, "https://solr.example.test")
                val engine = SearchEngine(solr)
                val register = RegisterClient(upstream, "https://register.example.test")
                routing {
                    legacyRoutes(legacyService(upstream, engine, register, "https://kartkatalog.test/"))
                    route(API_V1) { searchRoutes(SearchService(engine, AreaResolver(register), HvdResolver(register))) }
                }
            }

            val legacy = client.get("/search?text=Kart&limit=25&offset=2")
            val json = Json.parseToJsonElement(legacy.bodyAsText()).jsonObject
            assertEquals(HttpStatusCode.OK, legacy.status)
            assertEquals("no", legacy.headers[HttpHeaders.ContentLanguage])
            assertEquals("25", json.getValue("Limit").jsonPrimitive.content)
            assertEquals("2", json.getValue("Offset").jsonPrimitive.content)
            val result =
                json
                    .getValue("Results")
                    .jsonArray
                    .first()
                    .jsonObject
            assertEquals(
                "https://kartkatalog.test/metadata/test-uuid",
                result.getValue("ShowDetailsUrl").jsonPrimitive.content,
            )
            assertEquals("Kartverket", result.getValue("Organization").jsonPrimitive.content)
            assertEquals("Datasett", result.getValue("TypeTranslated").jsonPrimitive.content)
            assertTrue("Abstract" !in result)
            assertTrue("MapUrl" !in result)
            val area =
                json
                    .getValue("Facets")
                    .jsonArray
                    .first {
                        it.jsonObject["Name"]?.jsonPrimitive?.content == "area"
                    }.jsonObject
            val county =
                area
                    .getValue("FacetResults")
                    .jsonArray
                    .last()
                    .jsonObject
            assertEquals("Oslo", county.getValue("NameTranslated").jsonPrimitive.content)
            assertEquals(
                "0/03/0301",
                county
                    .getValue("FacetResults")
                    .jsonArray
                    .first()
                    .jsonObject
                    .getValue("Name")
                    .jsonPrimitive.content,
            )

            val modern = client.get("/api/v1/search?text=Kart&limit=25&offset=2")
            assertEquals(HttpStatusCode.OK, modern.status)
            assertContains(modern.bodyAsText(), "\"numFound\":1")
            assertFalse(modern.bodyAsText().contains("\"NumFound\""))
            assertTrue(paths.contains("/solr/metadata_all/select"))
            assertEquals(2, searchForms.size)
            // Same engine and core, but modern and legacy retain their own query semantics.
            assertNotEquals(searchForms[0], searchForms[1])
            val legacyCsv = client.get("/search?text=Kart&limit=25&offset=2&mediatype=csv")
            val modernCsv = client.get("/api/v1/search?text=Kart&limit=25&offset=2&mediatype=csv")
            assertEquals(HttpStatusCode.OK, modernCsv.status)
            assertContains(modernCsv.headers[HttpHeaders.ContentType].orEmpty(), "text/csv")
            assertEquals(
                legacyCsv.headers[HttpHeaders.ContentDisposition],
                modernCsv.headers[HttpHeaders.ContentDisposition],
            )
            assertEquals(legacyCsv.bodyAsText(), modernCsv.bodyAsText())
            upstream.close()
        }

    @Test
    fun `defaults to Norwegian when no language is provided`() =
        testApplication {
            val upstream = upstream()
            application {
                configureSerialization()
                val engine = SearchEngine(SolrClient(upstream, "https://solr.example.test"))
                val register = RegisterClient(upstream, "https://register.example.test")
                routing {
                    legacyRoutes(legacyService(upstream, engine, register, "https://kartkatalog.test"))
                    route(API_V1) { searchRoutes(SearchService(engine, AreaResolver(register), HvdResolver(register))) }
                }
            }

            val legacy = client.get("/search")
            assertEquals("no", legacy.headers[HttpHeaders.ContentLanguage])
            assertContains(legacy.headers[HttpHeaders.SetCookie].orEmpty(), "_culture=no")
            assertContains(legacy.bodyAsText(), "\"TypeTranslated\":\"Datasett\"")

            val modern = client.get("/api/v1/search")
            assertContains(modern.bodyAsText(), "\"typeTranslated\":\"Datasett\"")

            val csv = client.get("/api/v1/search?mediatype=csv")
            assertEquals("no", csv.headers[HttpHeaders.ContentLanguage])
            assertTrue(csv.bodyAsText().startsWith("Tittel;Type;Tema;Organisasjon;"))
            assertEquals(List(3) { "/solr/metadata_all/select" }, paths.filter { it.startsWith("/solr/") })
            upstream.close()
        }

    @Test
    fun `selects English core and localized labels and returns semicolon csv`() =
        testApplication {
            val upstream = upstream()
            application {
                configureSerialization()
                val engine = SearchEngine(SolrClient(upstream, "https://solr.example.test"))
                val register = RegisterClient(upstream, "https://register.example.test")
                routing {
                    legacyRoutes(legacyService(upstream, engine, register, "https://kartkatalog.test"))
                    route(API_V1) { searchRoutes(SearchService(engine, AreaResolver(register), HvdResolver(register))) }
                }
            }

            val english = client.get("/search?lang=en")
            assertEquals(HttpStatusCode.OK, english.status)
            assertEquals("en", english.headers[HttpHeaders.ContentLanguage])
            assertContains(english.bodyAsText(), "\"TypeTranslated\":\"Dataset\"")
            assertContains(english.bodyAsText(), "\"NameTranslated\":\"Area\"")
            assertTrue(paths.contains("/solr/metadata_all_en/select"))

            val csv = client.get("/search?mediatype=csv") { headers.append(HttpHeaders.AcceptLanguage, "en-US") }
            assertEquals(HttpStatusCode.OK, csv.status)
            assertContains(csv.headers[HttpHeaders.ContentType].orEmpty(), "text/csv")
            assertEquals("attachment; filename=kartkatalogen.csv", csv.headers[HttpHeaders.ContentDisposition])
            assertTrue(csv.bodyAsText().startsWith("Title;Type;Topic;Organization;Open data;DOK-data;Uuid;"))
            assertContains(csv.bodyAsText(), "\"Kart; \"\"test\"\"\";dataset;Natur;Kartverket;")
            val modernCsv =
                client.get("/api/v1/search") {
                    headers.append(HttpHeaders.Accept, "text/csv")
                    headers.append(HttpHeaders.AcceptLanguage, "en-US")
                }
            assertEquals("en", modernCsv.headers[HttpHeaders.ContentLanguage])
            assertEquals(csv.bodyAsText(), modernCsv.bodyAsText())
            assertTrue(paths.contains("/solr/metadata_all_en/select"))

            val cookieCsv =
                client.get("/search") {
                    headers.append(HttpHeaders.Cookie, "_culture=en")
                    headers.append(HttpHeaders.Accept, "text/csv")
                }
            assertEquals(HttpStatusCode.OK, cookieCsv.status)
            assertEquals("en", cookieCsv.headers[HttpHeaders.ContentLanguage])
            assertContains(cookieCsv.bodyAsText(), "Title;Type;Topic;")
            assertTrue(cookieCsv.headers[HttpHeaders.SetCookie] == null)
            upstream.close()
        }

    @Test
    fun `negotiates weighted headers and explicit csv media types on both routes`() =
        testApplication {
            val upstream = upstream()
            application {
                configureSerialization()
                val engine = SearchEngine(SolrClient(upstream, "https://solr.example.test"))
                val register = RegisterClient(upstream, "https://register.example.test")
                routing {
                    legacyRoutes(legacyService(upstream, engine, register, "https://kartkatalog.test"))
                    route(API_V1) { searchRoutes(SearchService(engine, AreaResolver(register), HvdResolver(register))) }
                }
            }

            val legacyJson =
                client.get("/search") {
                    headers.append(HttpHeaders.Accept, "text/csv;q=0.2, application/json;q=0.9")
                    headers.append(HttpHeaders.AcceptLanguage, "nb-NO;q=0.2, en-GB;q=0.8")
                }
            assertEquals(HttpStatusCode.OK, legacyJson.status)
            assertContains(legacyJson.headers[HttpHeaders.ContentType].orEmpty(), "application/json")
            assertEquals("en", legacyJson.headers[HttpHeaders.ContentLanguage])
            assertContains(legacyJson.bodyAsText(), "\"TypeTranslated\":\"Dataset\"")
            assertContains(legacyJson.headers[HttpHeaders.SetCookie].orEmpty(), "_culture=en")
            assertContains(legacyJson.headers[HttpHeaders.Vary].orEmpty(), "Accept-Language")

            val legacyCsv =
                client.get("/search?mediatype=application/csv") {
                    headers.append(HttpHeaders.Accept, "application/json;q=1, application/csv;q=0")
                    headers.append(HttpHeaders.AcceptLanguage, "en-US;q=0.8, nb-NO;q=0.2")
                }
            assertEquals(HttpStatusCode.OK, legacyCsv.status)
            assertContains(legacyCsv.headers[HttpHeaders.ContentType].orEmpty(), "application/csv")
            assertEquals("en", legacyCsv.headers[HttpHeaders.ContentLanguage])
            assertTrue(legacyCsv.bodyAsText().startsWith("Title;Type;Topic;"))

            val modernCsv =
                client.get("/api/v1/search") {
                    headers.append(HttpHeaders.Accept, "application/json;q=0.2, application/csv;q=0.8")
                    headers.append(HttpHeaders.AcceptLanguage, "nb-NO;q=1")
                    headers.append(HttpHeaders.Cookie, "_culture=en")
                }
            assertEquals(HttpStatusCode.OK, modernCsv.status)
            assertContains(modernCsv.headers[HttpHeaders.ContentType].orEmpty(), "application/csv")
            assertEquals("en", modernCsv.headers[HttpHeaders.ContentLanguage])
            assertTrue(modernCsv.bodyAsText().startsWith("Title;Type;Topic;"))

            val modernJson =
                client.get("/api/v1/search") {
                    headers.append(HttpHeaders.Accept, "text/csv;q=0.2, application/json;q=0.9")
                    headers.append(HttpHeaders.AcceptLanguage, "en-US")
                }
            assertEquals(HttpStatusCode.OK, modernJson.status)
            assertContains(modernJson.headers[HttpHeaders.ContentType].orEmpty(), "application/json")
            assertContains(modernJson.bodyAsText(), "\"numFound\":1")
            assertEquals("en", modernJson.headers[HttpHeaders.ContentLanguage])

            val legacyJsonOverride =
                client.get("/search?mediatype=json") {
                    headers.append(HttpHeaders.Accept, "text/csv")
                }
            assertEquals(HttpStatusCode.OK, legacyJsonOverride.status)
            assertContains(legacyJsonOverride.headers[HttpHeaders.ContentType].orEmpty(), "application/json")
            assertContains(legacyJsonOverride.bodyAsText(), "\"TypeTranslated\":\"Datasett\"")

            val modernJsonOverride =
                client.get("/api/v1/search?mediatype=json") {
                    headers.append(HttpHeaders.Accept, "text/csv")
                }
            assertEquals(HttpStatusCode.OK, modernJsonOverride.status)
            assertContains(modernJsonOverride.headers[HttpHeaders.ContentType].orEmpty(), "application/json")
            assertContains(modernJsonOverride.bodyAsText(), "\"numFound\":1")

            assertEquals(
                listOf(
                    "/solr/metadata_all_en/select",
                    "/solr/metadata_all_en/select",
                    "/solr/metadata_all_en/select",
                    "/solr/metadata_all_en/select",
                    "/solr/metadata_all/select",
                    "/solr/metadata_all/select",
                ),
                paths.filter { it.startsWith("/solr/") },
            )
            upstream.close()
        }

    @Test
    fun `csv skips area register lookup and json falls back to raw area codes`() =
        testApplication {
            val upstream = upstream(registerError = { true })
            application {
                configureSerialization()
                val engine = SearchEngine(SolrClient(upstream, "https://solr.example.test"))
                val register = RegisterClient(upstream, "https://register.example.test")
                routing {
                    legacyRoutes(legacyService(upstream, engine, register, "https://kartkatalog.test"))
                }
            }

            val csv = client.get("/search?mediatype=csv")
            assertEquals(HttpStatusCode.OK, csv.status)
            assertTrue(csv.bodyAsText().startsWith("Tittel;Type;Tema;Organisasjon;"))
            val acceptCsv = client.get("/search") { headers.append(HttpHeaders.Accept, "text/csv") }
            assertEquals(HttpStatusCode.OK, acceptCsv.status)
            assertEquals(csv.bodyAsText(), acceptCsv.bodyAsText())
            assertEquals(2, paths.count { it.startsWith("/solr/") })
            assertTrue(paths.none { it.startsWith("/api/sosi-kodelister/") })

            val json = client.get("/search")
            assertEquals(HttpStatusCode.OK, json.status)
            val result = Json.parseToJsonElement(json.bodyAsText()).jsonObject
            assertEquals("1", result.getValue("NumFound").jsonPrimitive.content)
            val row =
                result
                    .getValue("Results")
                    .jsonArray
                    .single()
                    .jsonObject
            assertEquals("test-uuid", row.getValue("Uuid").jsonPrimitive.content)
            assertEquals("0/03" to "0/03/0301", areaNames(json.bodyAsText()))
            assertEquals(1, paths.count { it.endsWith("/fylkesnummer") })
            upstream.close()
        }

    @Test
    fun `successful empty Solr search still attempts Register but returns json when it fails`() =
        testApplication {
            val upstream =
                upstream(
                    registerError = { true },
                    solrBody =
                        """
                        {
                          "responseHeader":{"status":0,"QTime":1},
                          "response":{"numFound":0,"start":0,"docs":[]},
                          "facet_counts":{"facet_fields":{}}
                        }
                        """.trimIndent(),
                )
            application {
                configureSerialization()
                val engine = SearchEngine(SolrClient(upstream, "https://solr.example.test"))
                val register = RegisterClient(upstream, "https://register.example.test")
                routing {
                    legacyRoutes(legacyService(upstream, engine, register, "https://kartkatalog.test"))
                }
            }

            val json = client.get("/search?limit=25&offset=2")
            assertEquals(HttpStatusCode.OK, json.status)
            val result = Json.parseToJsonElement(json.bodyAsText()).jsonObject
            assertEquals("0", result.getValue("NumFound").jsonPrimitive.content)
            assertEquals("25", result.getValue("Limit").jsonPrimitive.content)
            assertEquals("2", result.getValue("Offset").jsonPrimitive.content)
            assertTrue(result.getValue("Results").jsonArray.isEmpty())
            assertEquals(1, paths.count { it.endsWith("/fylkesnummer") })

            val csv = client.get("/search?mediatype=csv")
            assertEquals(HttpStatusCode.OK, csv.status)
            assertEquals("", csv.bodyAsText())
            assertEquals(1, paths.count { it.endsWith("/fylkesnummer") })
            assertEquals(2, paths.count { it.startsWith("/solr/") })
            upstream.close()
        }

    @Test
    fun `register failures are retried so area names return when register recovers`() =
        testApplication {
            val failingMunicipalities = AtomicBoolean(true)
            val upstream =
                upstream(
                    registerError = { path ->
                        failingMunicipalities.get() && path.endsWith("/kommunenummer")
                    },
                )
            application {
                configureSerialization()
                val engine = SearchEngine(SolrClient(upstream, "https://solr.example.test"))
                val register = RegisterClient(upstream, "https://register.example.test")
                routing {
                    legacyRoutes(legacyService(upstream, engine, register, "https://kartkatalog.test"))
                }
            }

            val first = client.get("/search")
            assertEquals(HttpStatusCode.OK, first.status)
            assertEquals("0/03" to "0/03/0301", areaNames(first.bodyAsText()))
            assertEquals(1, paths.count { it.endsWith("/fylkesnummer") })
            assertEquals(1, paths.count { it.endsWith("/kommunenummer") })

            failingMunicipalities.set(false)
            val recovered = client.get("/search")
            assertEquals(HttpStatusCode.OK, recovered.status)
            assertEquals("Oslo" to "Oslo", areaNames(recovered.bodyAsText()))
            assertEquals(2, paths.count { it.endsWith("/fylkesnummer") })
            assertEquals(2, paths.count { it.endsWith("/kommunenummer") })

            val cached = client.get("/search")
            assertEquals(HttpStatusCode.OK, cached.status)
            assertEquals("Oslo" to "Oslo", areaNames(cached.bodyAsText()))
            assertEquals(2, paths.count { it.endsWith("/fylkesnummer") })
            assertEquals(2, paths.count { it.endsWith("/kommunenummer") })
            upstream.close()
        }

    @Test
    fun `Solr failures return an empty successful legacy result`() =
        testApplication {
            val upstream = upstream(solrError = true, registerError = { true })
            application {
                configureSerialization()
                configureStatusPages()
                val engine = SearchEngine(SolrClient(upstream, "https://solr.example.test"))
                val register = RegisterClient(upstream, "https://register.example.test")
                routing {
                    legacyRoutes(legacyService(upstream, engine, register, "https://kartkatalog.test"))
                    route(API_V1) { searchRoutes(SearchService(engine, AreaResolver(register), HvdResolver(register))) }
                }
            }
            val response = client.get("/search?offset=2")
            assertEquals(HttpStatusCode.OK, response.status)
            val json = Json.parseToJsonElement(response.bodyAsText()).jsonObject
            assertEquals("0", json.getValue("NumFound").jsonPrimitive.content)
            assertEquals("10", json.getValue("Limit").jsonPrimitive.content)
            assertEquals("2", json.getValue("Offset").jsonPrimitive.content)
            assertEquals(0, json.getValue("Results").jsonArray.size)
            assertEquals(0, json.getValue("Facets").jsonArray.size)
            assertTrue("Type" !in json)
            val csv = client.get("/search?mediatype=csv")
            assertEquals(HttpStatusCode.OK, csv.status)
            assertEquals("", csv.bodyAsText())
            val modern = client.get("/api/v1/search?offset=2")
            assertEquals(HttpStatusCode.BadGateway, modern.status)
            val modernCsv = client.get("/api/v1/search?mediatype=csv")
            assertEquals(HttpStatusCode.BadGateway, modernCsv.status)
            assertEquals(4, paths.count { it.startsWith("/solr/") })
            assertTrue(paths.all { it.startsWith("/solr/") })
            upstream.close()
        }

    private fun ApplicationTestBuilder.simpleApp(upstream: HttpClient) {
        application {
            configureSerialization()
            val engine = SearchEngine(SolrClient(upstream, "https://solr.example.test"))
            val register = RegisterClient(upstream, "https://register.example.test")
            routing { legacyRoutes(legacyService(upstream, engine, register, "https://kartkatalog.test/")) }
        }
    }

    @Test
    fun `datasets-simple queries metadata_all with the fixed legacy query and type filter`() =
        testApplication {
            simpleApp(upstream(solrBody = solrResponse.replace("\"typename\"", "\"x\"")))

            val browser = client.get("/api/datasets-simple") { header(HttpHeaders.AcceptLanguage, "en-US,en;q=0.9") }
            assertContains(browser.bodyAsText(), "\"TypeTranslated\":\"Dataset\"")
            val english = client.get("/api/datasets-simple?lang=en") { header(HttpHeaders.AcceptLanguage, "nb") }
            assertContains(english.bodyAsText(), "\"TypeTranslated\":\"Dataset\"")
            assertEquals("en", english.headers[HttpHeaders.ContentLanguage])
            assertContains(english.headers[HttpHeaders.Vary].orEmpty(), "Accept-Language, Cookie")
            assertContains(english.headers[HttpHeaders.SetCookie].orEmpty(), "_culture=en")
            searchForms.clear()
            val response = client.get("/api/datasets-simple")
            val json = Json.parseToJsonElement(response.bodyAsText()).jsonObject
            assertEquals(HttpStatusCode.OK, response.status)
            assertEquals(
                "Datasett",
                json
                    .getValue("Results")
                    .jsonArray
                    .first()
                    .jsonObject
                    .getValue("TypeTranslated")
                    .jsonPrimitive.content,
            )
            assertTrue("/solr/metadata_all/select" in paths)
            val form = searchForms.single()
            assertContains(form, "ISO19115")
            assertContains(form, "rows=[1000]")
            assertContains(form, "fq=[-type:(service OR servicelayer OR software)]")
            assertEquals("1000", json.getValue("Limit").jsonPrimitive.content)
            assertEquals("1", json.getValue("Offset").jsonPrimitive.content)
            assertEquals("1", json.getValue("NumFound").jsonPrimitive.content)
            val result =
                json
                    .getValue("Results")
                    .jsonArray
                    .first()
                    .jsonObject
            assertEquals("test-uuid", result.getValue("Uuid").jsonPrimitive.content)
            assertEquals("Kartverket", result.getValue("Organization").jsonPrimitive.content)
        }

    @Test
    fun `datasets-simple uses the English Solr core and returns its English title`() =
        testApplication {
            val englishResponse =
                solrResponse.replace("Kart; \\\"test\\\"", "Map; \\\"test\\\"")
            simpleApp(upstream(solrBody = englishResponse))

            val response = client.get("/api/datasets-simple?lang=en")
            val result =
                Json
                    .parseToJsonElement(response.bodyAsText())
                    .jsonObject
                    .getValue("Results")
                    .jsonArray
                    .first()
                    .jsonObject

            assertEquals("Map; \"test\"", result.getValue("Title").jsonPrimitive.content)
            assertTrue("/solr/metadata_all_en/select" in paths)
        }

    @Test
    fun `datasets-simple answers 204 without body when solr fails`() =
        testApplication {
            simpleApp(upstream(solrError = true))

            val response = client.get("/api/datasets-simple")
            assertEquals(HttpStatusCode.NoContent, response.status)
            assertEquals("", response.bodyAsText())
        }

    private val serviceDoc =
        """
        {"responseHeader":{"status":0,"QTime":1},"response":{"numFound":1,"start":0,"docs":[{
          "uuid":"svc-1","title":"Kart & Data Æøå","type":"service","organizationgroup":"Kartverket",
          "organization_logo_url":"https://example.test:8080/logos/kv.png?v=1",
          "distribution_url":"https://wms.example.test/wms?request=GetCapabilities","distribution_protocol":"OGC:WMS",
          "distribution_name":"layer1","otherconstraintsaccess":"No restrictions",
          "ServiceDistributionAccessConstraint":"restricted"
        }]}}
        """.trimIndent()

    private fun ApplicationTestBuilder.metadataApp(upstream: HttpClient) {
        application {
            configureSerialization()
            val engine = SearchEngine(SolrClient(upstream, "https://solr.example.test"))
            val register = RegisterClient(upstream, "https://register.example.test")
            routing {
                legacyRoutes(
                    legacyService(upstream, engine, register, "https://kartkatalog.test/", "https://norgeskart.test/"),
                )
            }
        }
    }

    @Test
    fun `api metadata uuid reads the Norwegian metadata core by default and builds the legacy item`() =
        testApplication {
            metadataApp(upstream(solrBody = serviceDoc))

            val response = client.get("/api/metadata/svc-1")
            val json = Json.parseToJsonElement(response.bodyAsText()).jsonObject
            assertEquals(HttpStatusCode.OK, response.status)
            assertEquals(listOf("/solr/metadata_all/select"), paths.toList())
            assertContains(searchForms.single(), "uuid:\"svc\\-1\"")
            assertEquals("svc-1", json.getValue("Uuid").jsonPrimitive.content)
            assertEquals("Tjeneste", json.getValue("TypeTranslated").jsonPrimitive.content)
            assertEquals("label-tjeneste", json.getValue("TypeCssClass").jsonPrimitive.content)
            assertEquals("//example.test/logos/kv.png?v=1", json.getValue("OrganizationLogoUrl").jsonPrimitive.content)
            val download = "#!?zoom=3&lon=306722&lat=7197864&wms=https://wms.example.test/wms&addLayers=layer1"
            assertEquals(download, json.getValue("DownloadUrl").jsonPrimitive.content)
            assertEquals("https://norgeskart.test/$download", json.getValue("MapUrl").jsonPrimitive.content)
            assertEquals("true", json.getValue("ShowMapLink").jsonPrimitive.content)
            assertEquals("true", json.getValue("IsOpendata").jsonPrimitive.content)
            assertEquals("kartverket", json.getValue("OrganizationSeoName").jsonPrimitive.content)
            assertEquals("kart-and-data-aeoa", json.getValue("TitleSeo").jsonPrimitive.content)
            assertEquals("svc-1", json.getValue("ServiceUuid").jsonPrimitive.content)
            assertContains(json.getValue("MapTitleTag").jsonPrimitive.content, "krever spesiell tilgang")
        }

    @Test
    fun `api metadata uuid uses the English metadata core and title for lang en`() =
        testApplication {
            val englishServiceDoc = serviceDoc.replace("Kart & Data Æøå", "Maps & Data")
            metadataApp(upstream(solrBody = englishServiceDoc))

            val response = client.get("/api/metadata/svc-1?lang=en")
            val json = Json.parseToJsonElement(response.bodyAsText()).jsonObject

            assertEquals(HttpStatusCode.OK, response.status)
            assertEquals("en", response.headers[HttpHeaders.ContentLanguage])
            assertEquals(listOf("/solr/metadata_all_en/select"), paths.toList())
            assertEquals("Maps & Data", json.getValue("Title").jsonPrimitive.content)
            assertEquals("Service", json.getValue("TypeTranslated").jsonPrimitive.content)
            assertEquals("maps-and-data", json.getValue("TitleSeo").jsonPrimitive.content)
        }

    @Test
    fun `api metadata uuid returns an item without Uuid when not found or solr fails`() =
        testApplication {
            val empty = """{"responseHeader":{"status":0,"QTime":1},"response":{"numFound":0,"start":0,"docs":[]}}"""
            metadataApp(upstream(solrBody = empty))
            val notFound = client.get("/api/metadata/missing")
            val json = Json.parseToJsonElement(notFound.bodyAsText()).jsonObject
            assertEquals(HttpStatusCode.OK, notFound.status)
            assertFalse("Uuid" in json)
            assertEquals("false", json.getValue("IsOpendata").jsonPrimitive.content)
        }

    @Test
    fun `api metadata uuid treats solr errors as not found`() =
        testApplication {
            metadataApp(upstream(solrError = true))
            val response = client.get("/api/metadata/x")
            assertEquals(HttpStatusCode.OK, response.status)
            assertFalse("Uuid" in Json.parseToJsonElement(response.bodyAsText()).jsonObject)
        }

    @Test
    fun `datasets-namespace queries resourceReferenceCodespace and returns the results`() =
        testApplication {
            simpleApp(
                upstream(
                    solrBody =
                        solrResponse.replace(
                            "\"type\":\"dataset\"",
                            "\"type\":\"dataset\",\"resourceReferenceCodeName\":\"N50\"",
                        ),
                ),
            )

            val response = client.get("/api/datasets-namespace?namespace=http://skjema.test/N50&limit=2000")
            val json = Json.parseToJsonElement(response.bodyAsText()).jsonObject
            assertEquals(HttpStatusCode.OK, response.status)
            assertTrue("/solr/metadata/select" in paths)
            val form = searchForms.single()
            assertContains(form, "resourceReferenceCodespace:http\\:\\/\\/skjema.test\\/N50")
            assertContains(form, "resourceReferenceCodeName")
            assertContains(form, "rows=[2000]")
            assertContains(form, "start=[0]")
            assertEquals(setOf("Results"), json.keys)
            val result =
                json
                    .getValue("Results")
                    .jsonArray
                    .first()
                    .jsonObject
            assertEquals("test-uuid", result.getValue("Uuid").jsonPrimitive.content)
            assertEquals("Kartverket", result.getValue("Organization").jsonPrimitive.content)
            assertEquals("N50", result.getValue("DatasetName").jsonPrimitive.content)
            assertEquals(setOf("Uuid", "Title", "Organization", "DatasetName"), result.keys)
        }

    @Test
    fun `datasets-namespace uses default limit and a one-based offset`() =
        testApplication {
            simpleApp(upstream())

            client.get("/api/datasets-namespace?namespace=ns&offset=11")
            val form = searchForms.single()
            assertContains(form, "rows=[10]")
            assertContains(form, "start=[10]")
        }

    @Test
    fun `datasets-namespace without namespace returns 204 without querying Solr`() =
        testApplication {
            simpleApp(upstream())

            val response = client.get("/api/datasets-namespace")
            assertEquals(HttpStatusCode.NoContent, response.status)
            assertEquals("", response.bodyAsText())
            assertTrue(searchForms.isEmpty())
        }

    @Test
    fun `datasets-namespace returns 204 on a Solr failure`() =
        testApplication {
            simpleApp(upstream(solrError = true))

            val response = client.get("/api/datasets-namespace?namespace=ns")
            assertEquals(HttpStatusCode.NoContent, response.status)
            assertEquals("", response.bodyAsText())
        }

    private val noHits = """{"responseHeader":{"status":0,"QTime":1},"response":{"numFound":0,"start":0,"docs":[]}}"""

    @Test
    fun `valid-dataset-name is invalid with the other uuid when the name is used by another record`() =
        testApplication {
            simpleApp(upstream(solrBody = solrResponse))

            val response = client.get("/api/valid-dataset-name?namespace=http://ns&datasetName=N50&uuid=my-uuid")
            val json = Json.parseToJsonElement(response.bodyAsText()).jsonObject
            assertEquals(HttpStatusCode.OK, response.status)
            assertEquals("false", json.getValue("IsValid").jsonPrimitive.content)
            assertEquals("test-uuid", json.getValue("Result").jsonPrimitive.content)
            assertTrue("/solr/metadata/select" in paths)
            val form = searchForms.single()
            assertContains(form, "resourceReferenceCodeName:\"N50\" AND -uuid:\"my\\-uuid\"")
        }

    @Test
    fun `valid-dataset-name is valid without Result when there is no hit and namespace is ignored`() =
        testApplication {
            simpleApp(upstream(solrBody = noHits))

            val response = client.get("/api/valid-dataset-name?datasetName=N50&uuid=my-uuid")
            assertEquals("""{"IsValid":true}""", response.bodyAsText())
        }

    @Test
    fun `valid-dataset-name without uuid is invalid and does not query Solr`() =
        testApplication {
            simpleApp(upstream(solrBody = noHits))

            val response = client.get("/api/valid-dataset-name?datasetName=N50")
            assertEquals("""{"IsValid":false}""", response.bodyAsText())
            assertTrue(searchForms.isEmpty())
        }

    @Test
    fun `valid-dataset-name without datasetName is valid`() =
        testApplication {
            simpleApp(upstream(solrBody = noHits))

            val response = client.get("/api/valid-dataset-name?uuid=my-uuid")
            assertEquals("""{"IsValid":true}""", response.bodyAsText())
            assertTrue(searchForms.isEmpty())
        }

    @Test
    fun `valid-dataset-name reports a Solr failure as invalid with 200`() =
        testApplication {
            simpleApp(upstream(solrError = true))

            val response = client.get("/api/valid-dataset-name?datasetName=N50&uuid=my-uuid")
            assertEquals(HttpStatusCode.OK, response.status)
            assertEquals("""{"IsValid":false,"Result":"Validation failed"}""", response.bodyAsText())
        }
}
