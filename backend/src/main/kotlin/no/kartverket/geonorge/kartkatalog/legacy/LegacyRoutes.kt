package no.kartverket.geonorge.kartkatalog.legacy

import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.response.respond
import io.ktor.server.response.respondText
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import kotlinx.coroutines.CancellationException
import no.kartverket.geonorge.kartkatalog.i18n.applyLanguageHeaders
import no.kartverket.geonorge.kartkatalog.i18n.negotiateLanguage
import no.kartverket.geonorge.kartkatalog.i18n.resolveLanguage
import no.kartverket.geonorge.kartkatalog.search.resolveSearchCsvContentType
import no.kartverket.geonorge.kartkatalog.search.respondSearchCsv
import no.kartverket.geonorge.kartkatalog.search.respondSearchJson
import org.slf4j.LoggerFactory

fun Route.legacyRoutes(service: LegacyService) {
    /**
     * Legacy-compatible catalog search. Returns the legacy Kartkatalog response contract as JSON or CSV.
     *
     * Query: text [String] Text to search for.
     * Query: limit [Int] Maximum number of results (default 10; clamped to at least 1).
     * Query: offset [Int] One-based result offset (default 1).
     * Query: orderby [String] Sort order (score, title, title_desc, organization, organization_desc, newest, updated, popularMetadata).
     * Query: listhidden [Boolean] Include hidden metadata (default false).
     * Query: facets[0]name [String] Facet field for indexed facet 0. Increment the index for each additional facet.
     * Query: facets[0]value [String] Facet value for indexed facet 0. Increment the index for each additional facet.
     * Query: mediatype [String] Select csv or a CSV media type; overrides Accept.
     * Query: lang [String] Response language, en or Norwegian (no, nb, nn).
     * Header: Accept-Language [String] Language preference used when lang is not supplied.
     * Header: Accept [String] Request text/csv or application/csv to receive a CSV export.
     * Cookie: _culture [String] Remembered response language.
     * Response: 200 text/csv [String] Search results as CSV.
     * Response: 200 application/json Legacy search results as JSON, or CSV when requested.
     * Response: 500 The legacy search request failed.
     */
    get("/search") {
        val params = call.request.queryParameters
        val language = call.resolveLanguage()
        call.applyLanguageHeaders(language)
        val csvContentType = call.resolveSearchCsvContentType()
        val request = LegacySearchRequest.fromQuery(params)
        try {
            if (csvContentType != null) {
                call.respondSearchCsv(service.searchHits(request, language), language, csvContentType)
            } else {
                call.respondSearchJson(service.search(request, language))
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            // The legacy controller returns a 500 rather than an upstream error for failures after querying Solr.
            LoggerFactory.getLogger("LegacySearchRoutes").error("Legacy-compatible search failed", e)
            call.respondSearchJson(
                mapOf(
                    "error" to "An error occurred while processing your search request",
                ),
                HttpStatusCode.InternalServerError,
            )
        }
    }

    /**
     * Legacy-compatible simple dataset list (used by MetadataEditor). Returns up to 1000 Norwegian-profile
     * ISO19115 datasets from the metadata core as legacy search JSON. Only organization is honoured.
     *
     * Query: organization [String] Optional organization filter; also adds the organization facet to the response.
     * Query: lang [String] Response language, en or Norwegian; takes precedence over the _culture cookie.
     * Header: Accept-Language [String] Language preference used when neither lang nor _culture is supplied.
     * Cookie: _culture [String] Remembered response language.
     * Response: 200 application/json Legacy search results as JSON.
     * Response: 204 The request failed (legacy returns no body on errors).
     */
    get("/api/datasets-simple") {
        val language = call.resolveLanguage()
        call.applyLanguageHeaders(language)
        call.response.headers.append(HttpHeaders.Vary, "Accept-Language, Cookie")
        try {
            call.respondSearchJson(service.simpleSearch(call.request.queryParameters["organization"], language))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            LoggerFactory.getLogger("LegacySearchRoutes").error("datasets-simple failed", e)
            // Legacy returns null on any error, which ASP.NET Core serialises as 204 No Content.
            call.respondText("", status = HttpStatusCode.NoContent)
        }
    }

    /**
     * Legacy-compatible list of datasets in a namespace (used by Register to sync namespace datasets).
     * Searches resourceReferenceCodespace in the metadata core. Only the fields Register reads are returned.
     *
     * Query: namespace [String] The namespace (resourceReferenceCodespace) to list datasets for.
     * Query: limit [Int] Maximum number of results (default 10).
     * Query: offset [Int] One-based result offset (default 0, treated as 1).
     * Response: 200 application/json Results with Uuid, Title, Organization and DatasetName per dataset.
     * Response: 204 The request failed or namespace is missing (legacy returns no body on errors).
     */
    get("/api/datasets-namespace") {
        val params = call.request.queryParameters
        val limit = params["limit"]?.toIntOrNull() ?: DEFAULT_NAMESPACE_LIMIT
        val offset = params["offset"]?.toIntOrNull() ?: 0
        try {
            // Legacy throws on a missing namespace, which is caught and returned as null (204).
            val namespace = requireNotNull(params["namespace"]) { "namespace is required" }
            call.respondSearchJson(service.namespaceDatasets(namespace, limit, offset))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            LoggerFactory.getLogger("LegacySearchRoutes").error("datasets-namespace failed", e)
            call.respondText("", status = HttpStatusCode.NoContent)
        }
    }

    /**
     * Legacy-compatible single metadata lookup (used by MetadataEditor and Geonorge.ApiServices to check that
     * a record exists in the catalogue). Reads the language-specific metadata core and returns one flat item.
     *
     * Path: uuid [String] Metadata uuid.
     * Query: lang [String] Response language, en or Norwegian; takes precedence over the _culture cookie.
     * Header: Accept-Language [String] Language preference used when neither lang nor _culture is supplied.
     * Cookie: _culture [String] Remembered response language.
     * Response: 200 application/json The item; for an unknown uuid (or a Solr error) an object without Uuid.
     * Response: 204 The request failed (legacy returns no body on errors).
     */
    get("/api/metadata/{uuid}") {
        val uuid = call.parameters["uuid"].orEmpty()
        val language = call.resolveLanguage()
        call.applyLanguageHeaders(language)
        call.response.headers.append(HttpHeaders.Vary, "Accept-Language, Cookie")
        try {
            call.respondSearchJson(service.metadataItem(uuid, language))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            LoggerFactory.getLogger("LegacySearchRoutes").error("api/metadata/{uuid} failed", e)
            call.respondText("", status = HttpStatusCode.NoContent)
        }
    }

    /**
     * Legacy-compatible check of whether a dataset name (resourceReferenceCodeName) is already used by another
     * metadata record (used by MetadataEditor). The name is unique across namespaces.
     *
     * Query: datasetName [String] The dataset name to check. If missing, nothing can match and IsValid is true.
     * Query: uuid [String] The record being edited; excluded from the check. If missing, IsValid is false.
     * Query: namespace [String] Currently ignored, as in legacy.
     * Response: 200 application/json IsValid, and Result (the conflicting uuid, or an error message when IsValid=false).
     */
    get("/api/valid-dataset-name") {
        val params = call.request.queryParameters
        call.respondSearchJson(service.validDatasetName(params["datasetName"], params["uuid"]))
    }

    /**
     * Legacy-compatible metadata lookup (used by Register, ApiServices, Produktark, Rapportgenerator,
     * Kartografi, MetadataEditor and the download client). Returns a PascalCase subset of the legacy
     * metadata view model; null fields are omitted.
     *
     * Path: uuid [String] Metadata uuid.
     * Query: lang [String] Response language, en or Norwegian (no, nb, nn).
     * Header: Accept-Language [String] Language preference used when lang is not supplied.
     * Cookie: _culture [String] Remembered response language.
     * Response: 200 application/json The metadata.
     * Response: 404 The metadata was not found.
     * Response: 500 The lookup failed.
     */
    get("/api/getdata/{uuid}") {
        val uuid = call.parameters["uuid"].orEmpty()
        val language = call.resolveLanguage()
        call.applyLanguageHeaders(language)
        call.response.headers.append(HttpHeaders.Vary, "Accept-Language, Cookie")
        try {
            val data = service.getData(uuid, language)
            if (data == null) {
                call.respondSearchJson(mapOf("error" to "Record not found"), HttpStatusCode.NotFound)
            } else {
                call.respondSearchJson(data)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            LoggerFactory.getLogger("LegacyMetadataRoutes").error("Legacy-compatible getdata failed", e)
            call.respondSearchJson(
                mapOf("error" to "An error occurred while fetching metadata"),
                HttpStatusCode.InternalServerError,
            )
        }
    }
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
        call.respond(service.getDistributions(uuid, call.negotiateLanguage()))
    }
}
