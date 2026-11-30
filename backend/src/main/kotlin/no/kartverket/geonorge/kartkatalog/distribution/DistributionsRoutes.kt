package no.kartverket.geonorge.kartkatalog.distribution

import io.ktor.http.HttpStatusCode
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import no.kartverket.geonorge.kartkatalog.i18n.negotiateLanguage

// TODO: flytt alt i distribution-pakken til legacy-pakken, det er der den hører til
fun Route.distributionsRoutes(distributionsService: DistributionsService) {
    /**
     * Returns distributions for a metadata record, its related records and, for datasets, related applications.
     *
     * Path: uuid [String] Metadata record UUID.
     * Query: lang [String] Response language, en or Norwegian (no, nb, nn). Missing English values fall back to Norwegian per field.
     * Header: Accept-Language [String] Language preference used when neither lang nor _culture selects a supported language.
     * Cookie: _culture [String] Remembered response language, used when lang does not select a supported language. Set when lang is supplied or no cookie exists.
     * Response: 200 application/json List of distributions with Uuid, Protocol and Title.
     * Response: 400 Missing UUID.
     */
    get("/api/distributions/{uuid}") {
        val uuid =
            call.parameters["uuid"]?.takeIf { it.isNotBlank() }
                ?: return@get call.respond(HttpStatusCode.BadRequest, mapOf("error" to "Missing id"))
        call.respond(distributionsService.getDistributions(uuid, call.negotiateLanguage()))
    }
}
