package no.kartverket.geonorge.kartkatalog.routes

import io.ktor.client.request.get
import io.ktor.http.HttpStatusCode
import io.ktor.server.routing.routing
import io.ktor.server.testing.testApplication
import no.kartverket.geonorge.kartkatalog.auth.authRoutes
import no.kartverket.geonorge.kartkatalog.config.configureSerialization
import no.kartverket.geonorge.kartkatalog.config.configureStatusPages
import kotlin.test.Test
import kotlin.test.assertEquals

class AuthRoutesTest {
    @Test
    fun `token endpoint requires a GeoID session`() =
        testApplication {
            application {
                val authentication = configureTestAuthentication()
                configureSerialization()
                configureStatusPages()
                routing { authRoutes(authentication) }
            }

            val response = createClient { followRedirects = false }.get("/internal/auth/geoid/token")

            assertEquals(HttpStatusCode.Unauthorized, response.status)
        }
}
