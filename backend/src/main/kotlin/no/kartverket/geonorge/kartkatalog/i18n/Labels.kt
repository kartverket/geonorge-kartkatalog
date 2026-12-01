package no.kartverket.geonorge.kartkatalog.i18n

/**
 * Felles norske/engelske tekster. Engelske verdier følger Register (`?lang=en`) og den engelske Solr-kjernen
 * (`metadata_all_en`) der de finnes, slik at fasettverdier fra begge kjernene kan slås opp mot samme oppføring.
 */
object Labels {
    private val types: Map<String, Localized> =
        mapOf(
            "dataset" to Localized("Datasett", "Dataset"),
            "software" to Localized("Applikasjon", "Application"),
            "service" to Localized("Tjeneste", "Service"),
            "servicelayer" to Localized("Tjenestelag", "Service layer"),
            "series" to Localized("Datasettserie", "Dataset series"),
            "dimensionGroup" to Localized("Datapakke", "Data package"),
        )

    /** Visningsnavn for hierarkinivå (type). Ukjente typer returneres uendret. */
    fun type(
        type: String?,
        language: Language,
    ): String? = type?.let { types[it]?.get(language) ?: it }

    /** Fasettnavn i det nye API-et, i visningsrekkefølge. */
    val facets: Map<String, Localized> =
        linkedMapOf(
            "type" to Localized("Type", "Type"),
            "theme" to Localized("Tema", "Topic"),
            "organizations" to Localized("Utgiver", "Publisher"),
            "area" to Localized("Geografisk område", "Geographic area"),
            "dataaccess" to Localized("Tilgang til data", "Access to data"),
            "DistributionProtocols" to Localized("Distribusjonsform", "Distribution form"),
            "nationalinitiative" to Localized("Samarbeid og lover", "Cooperation and laws"),
        )

    /** Nasjonal temainndeling (Register: nasjonal-temainndeling), i filterrekkefølge. */
    val themes: List<Localized> =
        listOf(
            Localized("Basis geodata", "Base maps"),
            Localized("Natur", "Nature"),
            Localized("Flyfoto", "Aerial photography"),
            Localized("Høydedata", "Elevation"),
            Localized("Eiendom", "Property"),
            Localized("Landskap", "Landscape"),
            Localized("Samferdsel", "Transportation"),
            Localized("Plan", "Planning"),
            Localized("Geologi", "Geology"),
            Localized("Friluftsliv", "Outdoor activities"),
            Localized("Befolkning", "Demography"),
            Localized("Landbruk", "Agriculture"),
            Localized("Annen", "Other"),
            Localized("Samfunnssikkerhet", "Crisis management"),
            Localized("Kyst og fiskeri", "Marine activities"),
            Localized("Vær og klima", "Weather and climate"),
            Localized("Kulturminner", "Cultural heritage"),
            Localized("Energi", "Energy"),
            Localized("Forurensning", "Pollution"),
        )

    val dataAccess: List<Localized> =
        listOf(
            Localized("Åpne data", "Open data"),
            Localized("Norge digitalt begrenset", "Norway Digital restricted"),
            Localized("Skjermede data", "Restricted data"),
        )

    /** Distribusjonsformer (Register: distribusjonstyper), i filterrekkefølge. */
    val distributionProtocols: List<Localized> =
        listOf(
            Localized("WMS-tjeneste", "WMS service"),
            Localized("WFS-tjeneste", "WFS service"),
            Localized("Geonorge nedlastning", "Geonorge download"),
            Localized("OGC API-Features"),
            Localized("REST-API"),
            Localized("Egen nedlastningsside", "External download site"),
            Localized("WMTS-tjeneste", "WMTS service"),
            Localized("OGC:OAPIF"),
            Localized("Geonorge filnedlastning", "Geonorge file download"),
            Localized("WCS-tjeneste", "WCS service"),
            Localized("Webside", "Website"),
            Localized("OGC Catalogue Service for the Web"),
            Localized("OPeNDAP"),
            Localized("OGC API-Coverages"),
            Localized("Webservice", "Web service"),
            Localized("Atom Feed"),
            Localized("Ingen online tilgang", "No online access"),
        )

    /** Områdeverdier som ikke er fylkes-/kommunekoder, men som vises i områdefilteret. */
    val namedAreas: List<Localized> =
        listOf(
            Localized("Norge", "Norway"),
            Localized("Havområder", "Sea areas"),
        )

    val spatialScopes: List<Localized> =
        listOf(
            Localized("Global"),
            Localized("Europeisk", "European"),
            Localized("Nasjonal", "National"),
            Localized("Regional"),
            Localized("Lokal", "Local"),
        )

    val datasetLanguages: Map<String, Localized> =
        mapOf(
            "nor" to Localized("Norsk", "Norwegian"),
            "nob" to Localized("Norsk bokmål", "Norwegian Bokmål"),
            "nno" to Localized("Norsk nynorsk", "Norwegian Nynorsk"),
            "eng" to Localized("Engelsk", "English"),
            "sme" to Localized("Nordsamisk", "Northern Sami"),
            "swe" to Localized("Svensk", "Swedish"),
            "dan" to Localized("Dansk", "Danish"),
        )

    /** Dekningsområde fra metadata (engelske kodeverdier) til visningsnavn. */
    fun spatialScope(
        raw: String,
        language: Language,
    ): String = spatialScopes.firstOrNull { it.en == raw }?.get(language) ?: raw

    val openData = Localized("Åpne data", "Open data")
    val norwayDigitalRestricted = Localized("Norge digitalt-begrenset", "Norway Digital restricted")
    val dokDataset = Localized("DOK-datasett", "DOK dataset")
    val localDokDataset = Localized("Lokalt DOK-datasett", "Local DOK dataset")
    val highValueDataset = Localized("High value dataset")

    /** Rekkefølgeindeks der norsk og engelsk verdi deler plass, så begge Solr-kjernene sorteres likt. */
    fun orderIndex(values: List<Localized>): Map<String, Int> =
        buildMap {
            values.forEachIndexed { index, value ->
                putIfAbsent(value.no, index)
                putIfAbsent(value.en, index)
            }
        }
}
