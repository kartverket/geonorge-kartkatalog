package no.kartverket.geonorge.kartkatalog.routes

import io.ktor.client.request.get
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.response.respondText
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.route
import io.ktor.server.routing.routing
import io.ktor.server.testing.testApplication
import no.kartverket.geonorge.kartkatalog.API_V1
import no.kartverket.geonorge.kartkatalog.deprecatedAlias
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class ApiVersioningTest {
    private fun Route.thingRoutes() {
        get("/things/{id}") { call.respondText("thing ${call.parameters["id"]}") }
    }

    private fun versionedApp(block: suspend io.ktor.server.testing.ApplicationTestBuilder.() -> Unit) =
        testApplication {
            application {
                routing {
                    route(API_V1) { thingRoutes() }
                    deprecatedAlias("/api") { thingRoutes() }
                    deprecatedAlias("") { thingRoutes() }
                }
            }
            block()
        }

    @Test
    fun `versioned path is not marked deprecated`() =
        versionedApp {
            val response = client.get("/api/v1/things/42")

            assertEquals(HttpStatusCode.OK, response.status)
            assertEquals("thing 42", response.bodyAsText())
            assertNull(response.headers["Deprecation"])
            assertNull(response.headers["Sunset"])
            assertNull(response.headers[HttpHeaders.Link])
        }

    @Test
    fun `alias under old prefix serves same route and is marked deprecated`() =
        versionedApp {
            val response = client.get("/api/things/42")

            assertEquals(HttpStatusCode.OK, response.status)
            assertEquals("thing 42", response.bodyAsText())
            assertDeprecated(response)
        }

    @Test
    fun `alias at root serves same route and is marked deprecated`() =
        versionedApp {
            val response = client.get("/things/42?url=a%26b&x=1")

            assertEquals(HttpStatusCode.OK, response.status)
            assertDeprecated(response)
        }

    private fun assertDeprecated(response: HttpResponse) {
        // 2026-11-06T00:00:00Z
        assertEquals("@1793923200", response.headers["Deprecation"])
        // Three months after deprecation, as IMF-fixdate.
        assertEquals("Sat, 06 Feb 2027 00:00:00 GMT", response.headers["Sunset"])
        assertNull(response.headers[HttpHeaders.Link])
    }
}
