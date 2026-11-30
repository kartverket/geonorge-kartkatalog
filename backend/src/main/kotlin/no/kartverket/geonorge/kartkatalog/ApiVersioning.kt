package no.kartverket.geonorge.kartkatalog

import io.ktor.server.application.createRouteScopedPlugin
import io.ktor.server.routing.Route
import io.ktor.server.routing.RouteSelector
import io.ktor.server.routing.RouteSelectorEvaluation
import io.ktor.server.routing.RoutingResolveContext
import io.ktor.server.routing.openapi.describe
import io.ktor.server.routing.route
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.time.Instant
import kotlin.time.toJavaInstant

const val API_V1 = "/api/v1"

// When the unversioned public paths were superseded by API_V1.
private val UNVERSIONED_DEPRECATED_AT = Instant.parse("2026-11-06T00:00:00Z")

// When the unversioned public paths may stop responding: three months after deprecation.
private val UNVERSIONED_SUNSET_AT =
    UNVERSIONED_DEPRECATED_AT
        .toJavaInstant()
        .atOffset(ZoneOffset.UTC)
        .plusMonths(3)

// IMF-fixdate (RFC 9110 section 5.6.7), the format the Sunset header requires.
private val IMF_FIXDATE = DateTimeFormatter.ofPattern("EEE, dd MMM yyyy HH:mm:ss 'GMT'", Locale.US)

// Response headers for deprecated paths: Deprecation per RFC 9745, Sunset per RFC 8594.
private val DEPRECATED_ALIAS_HEADERS =
    listOf(
        "Deprecation" to "@${UNVERSIONED_DEPRECATED_AT.epochSeconds}",
        "Sunset" to IMF_FIXDATE.format(UNVERSIONED_SUNSET_AT),
    )

private val DeprecatedAlias =
    createRouteScopedPlugin("DeprecatedAlias") {
        onCall { call ->
            DEPRECATED_ALIAS_HEADERS.forEach { (name, value) -> call.response.headers.append(name, value) }
        }
    }

private data class DeprecatedAliasSelector(
    val oldPrefix: String,
) : RouteSelector() {
    override suspend fun evaluate(
        context: RoutingResolveContext,
        segmentIndex: Int,
    ): RouteSelectorEvaluation = RouteSelectorEvaluation.Transparent

    override fun toString(): String = "(deprecated alias of $API_V1)"
}

/**
 * Serves the routes in [build] at their pre-versioning location under [oldPrefix],
 * flagging every response as deprecated (with a sunset date) and every operation as `deprecated` in the OpenAPI docs.
 */
fun Route.deprecatedAlias(
    oldPrefix: String,
    build: Route.() -> Unit,
) {
    val alias = createChild(DeprecatedAliasSelector(oldPrefix))
    alias.install(DeprecatedAlias)
    alias.describe { deprecated = true }
    if (oldPrefix.isEmpty()) alias.build() else alias.route(oldPrefix, build)
}

private data class ApiVersionSelector(
    val label: String,
) : RouteSelector() {
    override suspend fun evaluate(
        context: RoutingResolveContext,
        segmentIndex: Int,
    ): RouteSelectorEvaluation = RouteSelectorEvaluation.Transparent

    override fun toString(): String = "(api version $label)"
}

/** Registers the routes in [build] at [API_V1], so [tagArea] labels them as `v1` in the OpenAPI docs. */
fun Route.apiV1(build: Route.() -> Unit) {
    createChild(ApiVersionSelector("v1")).route(API_V1, build)
}

/**
 * Tags the routes below with [area] plus the API version they are mounted under (see [apiV1] and
 * [deprecatedAlias]), so Swagger shows e.g. "Search (v1)" and "Search (deprecated)" as separate groups.
 */
fun Route.tagArea(area: String) {
    val version =
        generateSequence(this) { it.parent }.firstNotNullOfOrNull {
            when (val selector = it.selector) {
                is ApiVersionSelector -> selector.label
                is DeprecatedAliasSelector -> "deprecated"
                else -> null
            }
        }
    describe { tag(if (version == null) area else "$area ($version)") }
}
