package no.kartverket.geonorge.kartkatalog.auth

import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.auth.authenticateWith
import io.ktor.server.auth.principal
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable
import no.kartverket.geonorge.kartkatalog.config.GeoIdAuthentication

@Serializable
data class AuthInfoResponse(
    val name: String,
    val organizationName: String? = null,
)

@Serializable
data class GeoIdTokenResponse(
    val accessToken: String,
)

fun Route.authRoutes(authentication: GeoIdAuthentication) {
    authenticateWith(authentication.provider.session) {
        route("/api/me/geoid") {
            /**
             * Returns the authenticated GeoID user's name.
             *
             * Cookie: GEOID_SESSION [String] Authenticated GeoID session cookie.
             * Response: 200 application/json [AuthInfoResponse] The current user.
             * Response: 401 The authenticated user has no available name.
             */
            get {
                val info = call.principal.userInfo
                val name = info.name
                if (!name.isNullOrBlank()) {
                    call.respond(AuthInfoResponse(name = name))
                } else {
                    call.respond(HttpStatusCode.Unauthorized)
                }
            }
        }

        // Skal kun nås fra frontend-serveren (internt), aldri fra nettleseren via ingress
        route("/internal/auth/geoid/token") {
            /**
             * Returns the GeoID access token for the session, used by the frontend server for restricted downloads.
             *
             * Cookie: GEOID_SESSION [String] Authenticated GeoID session cookie.
             * Response: 200 application/json [GeoIdTokenResponse] The session's access token.
             * Response: 401 No valid GeoID session.
             */
            get {
                call.response.header(HttpHeaders.CacheControl, "no-store")
                call.respond(GeoIdTokenResponse(accessToken = call.principal.accessToken))
            }
        }
    }
}
