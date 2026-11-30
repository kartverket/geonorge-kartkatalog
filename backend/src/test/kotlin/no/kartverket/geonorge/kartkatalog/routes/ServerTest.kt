package no.kartverket.geonorge.kartkatalog.routes

import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.Url
import io.ktor.server.application.install
import io.ktor.server.application.plugin
import io.ktor.server.plugins.forwardedheaders.XForwardedHeaders
import io.ktor.server.routing.RoutingRoot
import io.ktor.server.routing.getAllRoutes
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import no.kartverket.geonorge.kartkatalog.API_V1
import no.kartverket.geonorge.kartkatalog.config.AppConfig
import no.kartverket.geonorge.kartkatalog.config.configureHttp
import no.kartverket.geonorge.kartkatalog.config.configureMetrics
import no.kartverket.geonorge.kartkatalog.config.configureSerialization
import no.kartverket.geonorge.kartkatalog.config.configureStatusPages
import no.kartverket.geonorge.kartkatalog.configureRouting
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class ServerTest {
    @Test
    fun `oidc login uses forwarded https for callback`() =
        testApplication {
            application {
                install(XForwardedHeaders)
                configureTestAuthentication()
            }
            val noRedirectClient = createClient { followRedirects = false }
            val response =
                noRedirectClient.get("/oidc/test-geoid/login") {
                    header(HttpHeaders.XForwardedProto, "https")
                    header(HttpHeaders.XForwardedHost, "api.example.com")
                }

            assertEquals(HttpStatusCode.Found, response.status)
            val location = requireNotNull(response.headers[HttpHeaders.Location])
            assertEquals(
                "https://api.example.com/oidc/test-geoid/callback",
                Url(location).parameters["redirect_uri"],
            )
        }

    @Test
    fun `oidc login uses forwarded frontend port for callback`() =
        testApplication {
            application {
                install(XForwardedHeaders)
                configureTestAuthentication("http://localhost:8080/beta/api/auth/geoid/callback")
            }
            val noRedirectClient = createClient { followRedirects = false }
            val response =
                noRedirectClient.get("/oidc/test-geoid/login") {
                    header(HttpHeaders.XForwardedProto, "http")
                    header(HttpHeaders.XForwardedHost, "localhost:3000")
                    header(HttpHeaders.XForwardedPort, "3000")
                }

            assertEquals(HttpStatusCode.Found, response.status)
            val location = requireNotNull(response.headers[HttpHeaders.Location])
            assertEquals(
                "http://localhost:3000/beta/api/auth/geoid/callback",
                Url(location).parameters["redirect_uri"],
            )
        }

    @Test
    fun `test root endpoint`() =
        testApplication {
            application {
                val authentication = configureTestAuthentication()
                configureMetrics()
                configureHttp()
                configureSerialization()
                configureStatusPages()
                configureRouting(appConfig, authentication)
            }
            assertEquals(HttpStatusCode.OK, client.get("/").status)
        }

    @Test
    fun `every public endpoint is versioned or a deprecated alias`() =
        testApplication {
            lateinit var endpoints: List<String>
            application {
                val authentication = configureTestAuthentication()
                configureRouting(appConfig, authentication)
                endpoints =
                    plugin(RoutingRoot)
                        .getAllRoutes()
                        .map {
                            it.toString().replace(
                                Regex("""\((authenticate [^)]*|undocumented|api version [^)]*)\)/"""),
                                "",
                            )
                        }
            }
            startApplication()

            // Endpoints that are intentionally outside the versioned API.
            val unversioned =
                setOf(
                    "/(method:GET)",
                    "/search/(method:GET)",
                    "/api/me/geoid/(method:GET)",
                    "/api/datasets-simple/(method:GET)",
                    "/api/datasets-namespace/(method:GET)",
                    "/api/metadata/{uuid}/(method:GET)",
                    "/api/valid-dataset-name/(method:GET)",
                )
            val stray =
                endpoints.filterNot { endpoint ->
                    endpoint.startsWith("$API_V1/") ||
                        endpoint.startsWith("/(deprecated alias of $API_V1)/") ||
                        endpoint.startsWith("/oidc/") ||
                        endpoint.startsWith("/swagger/") ||
                        endpoint in unversioned
                }
            assertTrue(stray.isEmpty(), "Endpoints outside $API_V1: $stray\nAll: $endpoints")
        }

    @Test
    fun `swagger groups endpoints by API area`() =
        testApplication {
            application {
                val authentication = configureTestAuthentication()
                configureHttp()
                configureSerialization()
                configureStatusPages()
                configureRouting(appConfig, authentication)
            }

            val openApi = Json.parseToJsonElement(client.get("/swagger/openapi.json").bodyAsText()).jsonObject
            val paths = openApi.getValue("paths").jsonObject

            fun tags(
                path: String,
                method: String = "get",
            ) = paths
                .getValue(path)
                .jsonObject
                .getValue(method)
                .jsonObject
                .getValue("tags")
                .jsonArray
                .map { it.jsonPrimitive.content }

            assertEquals(listOf("Search (v1)"), tags("/api/v1/search"))
            assertEquals(listOf("Metadata (v1)"), tags("/api/v1/metadata/{uuid}"))
            assertEquals(listOf("Distributions (v1)"), tags("/api/v1/distributions/{uuid}"))
            assertEquals(listOf("Search (deprecated)"), tags("/api/search"))
            assertEquals(listOf("Metadata (deprecated)"), tags("/metadata/{uuid}"))
            assertEquals(listOf("Distributions (deprecated)"), tags("/api/distributions/{uuid}"))

            // Only the deprecated aliases carry OpenAPI's `deprecated: true`; every documented path outside API_V1 is one,
            // apart from the routes the test OIDC provider registers under /oidc/.
            val operations =
                paths
                    .filterKeys { !it.startsWith("/oidc/") }
                    .flatMap { (path, item) -> item.jsonObject.values.map { path to it.jsonObject } }
            val deprecatedFlags =
                operations.map { (path, operation) ->
                    path to (operation["deprecated"]?.jsonPrimitive?.boolean ?: false)
                }
            assertTrue(deprecatedFlags.any { (path, _) -> path == "/api/search" })
            assertEquals(
                emptyList(),
                deprecatedFlags.filter { (path, deprecated) -> deprecated == path.startsWith("$API_V1/") },
                "Paths with the wrong OpenAPI deprecated flag",
            )

            val summary =
                paths
                    .getValue("/api/v1/distributions/{uuid}")
                    .jsonObject
                    .getValue("get")
                    .jsonObject
                    .getValue("summary")
                    .jsonPrimitive.content
            assertTrue(summary.startsWith("Returns the distributions"), "Unexpected summary: $summary")
            println(
                paths.entries.map { (p, v) ->
                    p to
                        v.jsonObject.values
                            .first()
                            .jsonObject["tags"]
                },
            )

            val hidden =
                listOf(
                    "/",
                    "/api/me/geoid",
                    "/api/v1/download/order",
                    "/api/download/order",
                    "/api/download/options/{uuid}",
                    "/actuator/prometheus",
                )
            assertTrue(hidden.none { it in paths }, "Undocumented paths leaked into swagger: ${paths.keys}")
        }

    private val appConfig =
        AppConfig(
            mapOf(
                "GEONETWORK_BASE_URL" to "https://test.example.com/geonetwork",
                "REGISTER_BASE_URL" to "https://test.example.com/register",
                "SOLR_BASE_URL" to "https://test.example.com/solr",
                "NORGESKART_BASE_URL" to "https://test.example.com/norgeskart",
                "GEOID_ISSUER" to "https://test.example.com/geoid",
                "GEOID_CLIENT_ID" to "kartkatalog-test",
                "GEOID_CLIENT_SECRET" to "test-secret",
                "PUBLIC_BASE_URL" to "https://test.example.com/kartkatalog",
                "TOKEN_EXCHANGE_URL" to "https://test.example.com/token-exchange",
            ),
        )
}
