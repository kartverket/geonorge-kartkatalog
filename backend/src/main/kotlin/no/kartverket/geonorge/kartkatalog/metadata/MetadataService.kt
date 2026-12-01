package no.kartverket.geonorge.kartkatalog.metadata

import no.kartverket.geonorge.kartkatalog.i18n.Language
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.MetadataRecordSource
import no.kartverket.geonorge.kartkatalog.integrations.register.RegisterClient
import no.kartverket.geonorge.kartkatalog.metadata.models.ProductMetadata
import no.kartverket.geonorge.kartkatalog.metadata.models.ProduktarkItem
import no.kartverket.geonorge.kartkatalog.metadata.models.ProduktspesifikasjonItem
import no.kartverket.geonorge.kartkatalog.metadata.models.TegnereglerItem
import no.kartverket.geonorge.kartkatalog.metadata.models.toProduktarkItem
import no.kartverket.geonorge.kartkatalog.metadata.models.toProduktspesifikasjonItem
import no.kartverket.geonorge.kartkatalog.metadata.models.toTegnereglerItem

class MetadataService(
    private val recordSource: MetadataRecordSource,
    private val metadataMapper: MetadataMapper,
    private val registerClient: RegisterClient,
) {
    suspend fun getMetadata(
        uuid: String,
        language: Language = Language.DEFAULT,
    ): ProductMetadata {
        val record =
            recordSource.getRecordByUuid(uuid)
                ?: throw MetadataRecordNotFoundException(uuid)
        return metadataMapper.toProductMetadata(record, language)
    }

    suspend fun getTegneregler(uuid: String): TegnereglerItem? {
        val tegnereglerPath = getExtensionUrl(uuid, "tegnforklaring")
        return tegnereglerPath?.let {
            val seoname = it.substringAfterLast("/tegneregler/")
            registerClient.getTegneregler(seoname)?.toTegnereglerItem()
        }
    }

    suspend fun getProduktark(uuid: String): ProduktarkItem? {
        val produktarkPath = getExtensionUrl(uuid, "produktark")
        return produktarkPath?.let {
            val seoname = it.substringAfterLast("/produktark/")
            registerClient.getProduktark(seoname)?.toProduktarkItem()
        }
    }

    suspend fun getProduktspesifikasjon(uuid: String): ProduktspesifikasjonItem? {
        val produktspesifikasjonPath = getExtensionUrl(uuid, "produktspesifikasjon")
        return produktspesifikasjonPath?.let {
            val seoname = it.substringAfterLast("/produktspesifikasjoner/")
            registerClient.getProduktspesifikasjon(seoname)?.toProduktspesifikasjonItem()
        }
    }

    private suspend fun getExtensionUrl(
        uuid: String,
        type: String,
    ): String? {
        val record = recordSource.getRecordByUuid(uuid) ?: throw MetadataRecordNotFoundException(uuid)
        return record.findExtensionUrl(type)
    }
}

class MetadataRecordNotFoundException(
    uuid: String,
) : RuntimeException("Metadata record not found for UUID: $uuid")
