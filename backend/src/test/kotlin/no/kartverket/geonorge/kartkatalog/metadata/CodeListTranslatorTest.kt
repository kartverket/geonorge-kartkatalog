package no.kartverket.geonorge.kartkatalog.metadata

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.runBlocking
import no.kartverket.geonorge.kartkatalog.i18n.Language
import no.kartverket.geonorge.kartkatalog.integrations.register.CodeList
import no.kartverket.geonorge.kartkatalog.integrations.register.RegisterClient
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class CodeListTranslatorTest {
    private val registerBaseUrl = "https://test.example.com/register"

    @Test
    fun `translate returns label when value matches codevalue`() =
        runBlocking {
            val translator =
                createTranslator(
                    responseContent = """{"containeditems": [{"label": "Continual", "codevalue": "continual"}]}""",
                )

            val translated = translator.translate(CodeList.MAINTENANCE_FREQUENCY, "continual")

            assertEquals("Continual", translated)
        }

    @Test
    fun `translate returns null for blank input`() =
        runBlocking {
            val translator = createTranslator(responseContent = """{"containeditems": []}""")

            val translated = translator.translate(CodeList.MAINTENANCE_FREQUENCY, " ")

            assertNull(translated)
        }

    @Test
    fun `translate falls back to original value when register call fails`() =
        runBlocking {
            val translator =
                createTranslator(
                    responseContent = "{}",
                    responseStatus = HttpStatusCode.InternalServerError,
                )

            val translated = translator.translate(CodeList.SPATIAL_REPRESENTATIONS, "vector")

            assertEquals("vector", translated)
        }

    @Test
    fun `english uses the english code list and falls back to norwegian when it fails`() =
        runBlocking {
            val requested = mutableListOf<String?>()
            var englishFails = false
            val engine =
                MockEngine { request ->
                    val lang = request.url.parameters["lang"]
                    requested += lang
                    if (lang == "en" && englishFails) {
                        respond("{}", HttpStatusCode.InternalServerError)
                    } else {
                        val label = if (lang == "en") "Continual" else "Kontinuerlig"
                        respond(
                            content = """{"containeditems": [{"label": "$label", "codevalue": "continual"}]}""",
                            headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                        )
                    }
                }
            val client = HttpClient(engine) { install(ContentNegotiation) { json() } }
            val translator = CodeListTranslator(RegisterClient(client, registerBaseUrl))

            assertEquals("Kontinuerlig", translator.translate(CodeList.MAINTENANCE_FREQUENCY, "continual"))
            assertEquals("Continual", translator.translate(CodeList.MAINTENANCE_FREQUENCY, "continual", Language.EN))
            assertEquals(listOf(null, "en"), requested)

            englishFails = true
            assertEquals(
                "Kontinuerlig",
                translator.translate(CodeList.SPATIAL_REPRESENTATIONS, "continual", Language.EN),
            )
        }

    private fun createTranslator(
        responseContent: String,
        responseStatus: HttpStatusCode = HttpStatusCode.OK,
    ): CodeListTranslator {
        val engine =
            MockEngine {
                respond(
                    content = responseContent,
                    status = responseStatus,
                    headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString()),
                )
            }
        val client = HttpClient(engine) { install(ContentNegotiation) { json() } }
        val registerClient = RegisterClient(client, registerBaseUrl)
        return CodeListTranslator(registerClient)
    }
}
