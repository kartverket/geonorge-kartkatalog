package no.kartverket.geonorge.kartkatalog.search

import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.route
import no.kartverket.geonorge.kartkatalog.i18n.applyLanguageHeaders
import no.kartverket.geonorge.kartkatalog.i18n.resolveLanguage
import no.kartverket.geonorge.kartkatalog.tagArea

fun Route.searchRoutes(searchService: SearchService) {
    route("/search") {
        tagArea("Search")

        /**
         * Searches the catalog. Returns JSON by default; CSV can be selected through Accept or mediatype.
         *
         * Query: text [String] Text to search for. The q parameter is accepted as an alias.
         * Query: q [String] Alias for text.
         * Query: limit [Int] Maximum number of results (default 10; clamped to 1-1000).
         * Query: offset [Int] One-based result offset (default 1).
         * Query: orderby [String] Sort order (score, title, title_desc, organization, organization_desc, newest, updated, popularMetadata).
         * Query: listhidden [Boolean] Include hidden metadata (default false).
         * Query: facets[0]name [String] Facet field for indexed facet 0. Increment the index for each additional facet.
         * Query: facets[0]value [String] Facet value for indexed facet 0. Increment the index for each additional facet.
         * Query: mediatype [String] Select csv or a CSV media type; overrides Accept.
         * Query: lang [String] Response language, en or Norwegian (no, nb, nn). English searches the English index and translates labels; missing English values fall back to Norwegian.
         * Header: Accept-Language [String] Language preference used when neither lang nor _culture selects a supported language.
         * Cookie: _culture [String] Remembered response language, used when lang does not select a supported language. Set when lang is supplied or no cookie exists.
         * Header: Accept [String] Request text/csv or application/csv to receive a CSV export.
         * Response: 200 text/csv [String] Search results as CSV.
         * Response: 200 application/json [SearchResponse] Search results as JSON, or CSV when requested.
         * Response: 502 The upstream search service failed.
         */
        get {
            val request =
                SearchRequest(
                    text = call.request.queryParameters["text"] ?: call.request.queryParameters["q"],
                    limit = call.request.queryParameters["limit"]?.toIntOrNull() ?: 10,
                    offset = call.request.queryParameters["offset"]?.toIntOrNull() ?: 1,
                    orderBy = call.request.queryParameters["orderby"] ?: "score",
                    listHidden = call.request.queryParameters["listhidden"]?.toBooleanStrictOrNull() ?: false,
                    facets = call.request.queryParameters.toFacetInputs(),
                )
            // resolveSearchCsvContentType sets Vary for Accept, Accept-Language and Cookie.
            val csvContentType = call.resolveSearchCsvContentType()
            val language = call.resolveLanguage()
            call.applyLanguageHeaders(language)
            if (csvContentType != null) {
                call.respondSearchCsv(searchService.searchHits(request, language), language, csvContentType)
            } else {
                call.respondSearchJson(searchService.search(request, language))
            }
        }
    }
}

private fun io.ktor.http.Parameters.toFacetInputs(): List<SearchFacetInput> {
    val facetIndices =
        names()
            .mapNotNull { key ->
                Regex("""facets\[(\d+)]name""")
                    .matchEntire(key)
                    ?.groupValues
                    ?.get(1)
                    ?.toIntOrNull()
            }.distinct()
            .sorted()

    return facetIndices.mapNotNull { index ->
        val name = this["facets[$index]name"]?.trim().orEmpty()
        val value = this["facets[$index]value"]?.trim().orEmpty()
        if (name.isBlank() || value.isBlank()) null else SearchFacetInput(name = name, value = value)
    }
}
