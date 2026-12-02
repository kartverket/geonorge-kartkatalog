package no.kartverket.geonorge.kartkatalog

import io.ktor.client.HttpClient
import io.ktor.client.engine.cio.CIO
import io.ktor.client.plugins.HttpTimeout
import io.ktor.http.ContentType
import io.ktor.openapi.OpenApiInfo
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationStopping
import io.ktor.server.plugins.swagger.swaggerUI
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.openapi.OpenApiDocSource
import io.ktor.server.routing.path
import io.ktor.server.routing.route
import io.ktor.server.routing.routing
import io.ktor.server.routing.routingRoot
import no.kartverket.geonorge.kartkatalog.auth.TokenExchangeClient
import no.kartverket.geonorge.kartkatalog.auth.authRoutes
import no.kartverket.geonorge.kartkatalog.config.AppConfig
import no.kartverket.geonorge.kartkatalog.config.GeoIdAuthentication
import no.kartverket.geonorge.kartkatalog.download.DownloadApiClient
import no.kartverket.geonorge.kartkatalog.download.DownloadInsightGroupsResolver
import no.kartverket.geonorge.kartkatalog.download.DownloadService
import no.kartverket.geonorge.kartkatalog.download.downloadRoutes
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.GeonetworkClient
import no.kartverket.geonorge.kartkatalog.integrations.met.MetClient
import no.kartverket.geonorge.kartkatalog.integrations.met.MetFallbackMetadataRecordSource
import no.kartverket.geonorge.kartkatalog.integrations.register.RegisterClient
import no.kartverket.geonorge.kartkatalog.integrations.solr.SolrClient
import no.kartverket.geonorge.kartkatalog.integrations.vertex.VertexAIClient
import no.kartverket.geonorge.kartkatalog.legacy.LegacyService
import no.kartverket.geonorge.kartkatalog.legacy.legacyRoutes
import no.kartverket.geonorge.kartkatalog.metadata.AreaResolver
import no.kartverket.geonorge.kartkatalog.metadata.CodeListTranslator
import no.kartverket.geonorge.kartkatalog.metadata.HvdResolver
import no.kartverket.geonorge.kartkatalog.metadata.LinkedDistributionsService
import no.kartverket.geonorge.kartkatalog.metadata.MetadataMapper
import no.kartverket.geonorge.kartkatalog.metadata.MetadataService
import no.kartverket.geonorge.kartkatalog.metadata.metadataRoutes
import no.kartverket.geonorge.kartkatalog.search.HybridSearchQueryBuilder
import no.kartverket.geonorge.kartkatalog.search.SearchEngine
import no.kartverket.geonorge.kartkatalog.search.SearchService
import no.kartverket.geonorge.kartkatalog.search.searchRoutes

fun Application.configureRouting(
    appConfig: AppConfig,
    authentication: GeoIdAuthentication,
) {
    val httpClient = HttpClient(CIO) { install(HttpTimeout) }
    val metClient = MetClient(httpClient, appConfig.metUrl)
    val recordSource =
        MetFallbackMetadataRecordSource(
            primary = GeonetworkClient(httpClient, appConfig.geonetworkBaseUrl),
            met = metClient,
        )
    val registerClient = RegisterClient(httpClient, appConfig.registerBaseUrl)
    val codeListTranslator = CodeListTranslator(registerClient)
    val areaResolver = AreaResolver(registerClient)
    val hvdResolver = HvdResolver(registerClient)
    val metadataMapper = MetadataMapper(codeListTranslator)
    val metadataService = MetadataService(recordSource, metadataMapper, registerClient)
    val solrClient = SolrClient(httpClient, appConfig.solrBaseUrl)
    val linkedDistributionsService = LinkedDistributionsService(solrClient, recordSource, metClient)
    val embeddingClient =
        appConfig.vertexAIConfig?.let {
            runCatching { VertexAIClient(it) }
                .onFailure { e -> environment.log.warn("Vertex AI client unavailable, vector search disabled", e) }
                .getOrNull()
        }
    val hybridQueryBuilder =
        appConfig.vectorSearchConfig
            .takeIf { it.enabled }
            ?.let(::HybridSearchQueryBuilder)
    val searchEngine =
        SearchEngine(
            solrClient = solrClient,
            embeddingClient = embeddingClient,
            hybridQueryBuilder = hybridQueryBuilder,
        )
    val searchService = SearchService(searchEngine, areaResolver, hvdResolver)
    val legacyService =
        LegacyService(
            searchEngine,
            registerClient,
            recordSource,
            solrClient,
            codeListTranslator,
            appConfig.publicBaseUrl,
            appConfig.staticNorgeskartUrl,
        )
    val downloadApiClient = DownloadApiClient(httpClient, appConfig.allowedDownloadClients)
    val downloadInsightGroupsResolver = DownloadInsightGroupsResolver(registerClient)
    val downloadService = DownloadService(downloadApiClient, downloadInsightGroupsResolver)
    val tokenExchangeClient = TokenExchangeClient(httpClient, appConfig.tokenExchangeUrl)

    monitor.subscribe(ApplicationStopping) { httpClient.close() }

    routing {
        swaggerUI("/swagger") {
            info =
                OpenApiInfo(
                    title = "Geonorge Kartkatalog API",
                    version = "1.0.0",
                    description =
                        "Search, metadata and distributions endpoints for the Geonorge map catalog.",
                )
            source =
                OpenApiDocSource.Routing(ContentType.Application.Json) {
                    routingRoot.descendants().filterNot {
                        it.isUndocumented || authentication.pluginRoutePaths.any { p -> it.path == p }
                    }
                }
            remotePath = "openapi.json"
        }
        undocumented {
            get("/") {
                call.respondText("Hello, World!")
            }

            // Copy of the old Kartkatalog search API; never versioned.
            legacyRoutes(legacyService)
        }

        apiV1 {
            searchRoutes(searchService)
            metadataRoutes(metadataService, linkedDistributionsService)

            downloadRoutes(downloadService, tokenExchangeClient, authentication)
        }

        // Session endpoints used only by our own frontend; not part of the versioned API.
        route("/api") {
            authRoutes(authentication)
        }

        // Pre-versioning paths, kept until clients have moved to API_V1.
        deprecatedAlias("/api") {
            searchRoutes(searchService)
            downloadRoutes(downloadService, tokenExchangeClient, authentication)
        }
        deprecatedAlias("") {
            metadataRoutes(metadataService, linkedDistributionsService)
        }
    }
}
