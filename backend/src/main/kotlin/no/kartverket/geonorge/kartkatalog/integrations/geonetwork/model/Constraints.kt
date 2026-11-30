package no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model

import kotlinx.serialization.Serializable

@Serializable
data class LegalConstraints(
    val accessConstraints: String? = null,
    val useConstraints: String? = null,
    val useLimitations: List<String> = emptyList(),
    val englishUseLimitations: List<String> = emptyList(),
    val otherConstraintsLink: String? = null,
    val otherConstraintsLinkText: String? = null,
    val otherConstraintsAccess: String? = null,
    val otherConstraintsAccessText: String? = null,
    val otherConstraintsAccessCode: String? = null,
)

@Serializable
data class SecurityConstraints(
    val classification: String? = null,
    val userNote: String? = null,
)
