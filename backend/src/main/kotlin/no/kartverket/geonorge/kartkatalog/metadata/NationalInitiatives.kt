package no.kartverket.geonorge.kartkatalog.metadata

import no.kartverket.geonorge.kartkatalog.i18n.Language

/**
 * Nasjonale initiativ (samarbeid og lover). Rekkefølgen styrer rekkefølgen på søkefilteret.
 */
object NationalInitiatives {
    data class Initiative(
        /** Verdien slik den kommer fra søkeindeksen, f.eks. "arealplanerPBL". */
        val facetValue: String,
        val label: String,
        /** Vises som kategori-tag øverst på produktsiden. */
        val showAsProductTag: Boolean = false,
        /** Engelsk visningsnavn (Register samarbeid-og-lover, `?lang=en`). Norsk brukes når det mangler. */
        val englishLabel: String = label,
        /** Fasettverdier fra den engelske søkekjernen som betyr det samme som [facetValue]. */
        val englishFacetValues: List<String> = emptyList(),
    ) {
        fun label(language: Language): String = if (language.isEnglish) englishLabel else label
    }

    val all: List<Initiative> =
        listOf(
            Initiative(
                "Det offentlige kartgrunnlaget",
                "Det offentlige kartgrunnlaget",
                englishLabel = "NSDI data",
                englishFacetValues = listOf("NSDI data"),
            ),
            Initiative("Geodata", "Geografiske data", englishLabel = "Geospatial"),
            Initiative("High value dataset", "High value dataset"),
            Initiative(
                "Jordobservasjon og miljø",
                "Jordobservasjon og miljø",
                englishLabel = "Earth observation and environment",
            ),
            Initiative(
                "Norge digitalt",
                "Norge digitalt",
                englishLabel = "Norway Digital",
                englishFacetValues = listOf("Norway Digital"),
            ),
            Initiative(
                "Norsk klimaservicesenter",
                "Norsk klimaservicesenter",
                englishLabel = "Norwegian Centre for Climate Services",
                englishFacetValues = listOf("Norwegian Centre for Climate Services"),
            ),
            Initiative(
                "arealplanerPBL",
                "Arealplaner underlagt PBL",
                englishLabel = "Planning data underlaying law",
                englishFacetValues = listOf("Planning data underlaying law"),
            ),
            Initiative("Nautisk informasjon", "Nautisk informasjon"),
            Initiative("MarineGrunnkart", "Marine grunnkart", showAsProductTag = true),
            Initiative("arcticSDI", "Arctic SDI"),
            Initiative("beredskapsbase", "Beredskapsbase"),
            Initiative("Inspire", "Inspire"),
            Initiative(
                "dataNorgeNo",
                "Data.norge.no",
                englishFacetValues = listOf("National public data catalog", "Felles datakatalog"),
            ),
            Initiative(
                "geodataloven",
                "Geodataloven",
                englishLabel = "Geodata Act",
                englishFacetValues = listOf("Geodata Act"),
            ),
            Initiative("Mareano", "Mareano", showAsProductTag = true),
            Initiative("modellbaserteVegprosjekter", "Modellbaserte vegprosjekter"),
            Initiative("ØkologiskGrunnkart", "Økologisk grunnkart", showAsProductTag = true),
        )

    private val byNormalizedValue: Map<String, Initiative> =
        buildMap {
            all.forEach { initiative ->
                (listOf(initiative.facetValue) + initiative.englishFacetValues).forEach { value ->
                    putIfAbsent(value.normalized(), initiative)
                }
            }
        }

    /**
     * Slår opp uavhengig av mellomrom og store/små bokstaver, siden nøkkelord i metadata varierer.
     * Engelske verdier fra `metadata_all_en` gir samme initiativ som den norske verdien.
     */
    fun find(value: String): Initiative? = byNormalizedValue[value.normalized()]

    private fun String.normalized(): String = replace(" ", "").lowercase()
}
