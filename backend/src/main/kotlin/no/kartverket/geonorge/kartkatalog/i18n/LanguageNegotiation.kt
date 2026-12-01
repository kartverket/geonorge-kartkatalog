package no.kartverket.geonorge.kartkatalog.i18n

import io.ktor.http.Cookie
import io.ktor.http.HttpHeaders
import io.ktor.http.parseHeaderValue
import io.ktor.server.application.ApplicationCall
import no.kartverket.geonorge.kartkatalog.search.validQuality

internal const val CULTURE_COOKIE = "_culture"
private const val CULTURE_COOKIE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60

internal fun resolveLanguage(
    lang: String?,
    cookie: String?,
    acceptLanguage: String?,
): Language {
    // An unsupported lang/cookie value falls through to the next priority instead of forcing Norwegian.
    listOf(lang, cookie).firstNotNullOfOrNull(Language::fromTag)?.let { return it }

    return parseHeaderValue(acceptLanguage)
        .mapNotNull { preference ->
            val quality = preference.validQuality()?.takeIf { it > 0.0 } ?: return@mapNotNull null
            Language.fromTag(preference.value)?.let { it to quality }
        }.maxByOrNull { it.second }
        ?.first ?: Language.DEFAULT
}

/** Resolves the request's language: supported `lang` query parameter, then `_culture` cookie, then Accept-Language. */
internal fun ApplicationCall.resolveLanguage(): Language =
    resolveLanguage(
        request.queryParameters["lang"],
        request.cookies[CULTURE_COOKIE],
        request.headers[HttpHeaders.AcceptLanguage],
    )

// Sets Content-Language and remembers the language in the _culture cookie when lang is given or no cookie exists.
// Callers set Vary themselves because it depends on what else the endpoint negotiates.
internal fun ApplicationCall.applyLanguageHeaders(language: Language) {
    response.headers.append(HttpHeaders.ContentLanguage, language.code)
    if (!request.queryParameters["lang"].isNullOrBlank() || request.cookies[CULTURE_COOKIE] == null) {
        response.cookies.append(
            Cookie(name = CULTURE_COOKIE, value = language.code, path = "/", maxAge = CULTURE_COOKIE_MAX_AGE_SECONDS),
        )
    }
}

/** Resolves the language, sets Content-Language/_culture, and marks the response as varying on the inputs used. */
internal fun ApplicationCall.negotiateLanguage(): Language =
    resolveLanguage().also {
        applyLanguageHeaders(it)
        response.headers.append(HttpHeaders.Vary, "Accept-Language, Cookie")
    }
