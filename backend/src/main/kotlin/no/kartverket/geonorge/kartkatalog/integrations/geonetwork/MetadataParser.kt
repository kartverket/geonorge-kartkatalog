package no.kartverket.geonorge.kartkatalog.integrations.geonetwork

import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.ApplicationSchemaInfo
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.BoundingBox
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.Contact
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.DataQualityMeasure
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.DistributionFormat
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.DistributionInfo
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.ExtensionResource
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.Keyword
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.KeywordGroup
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.LegalConstraints
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.MetadataDate
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.MetadataRecord
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.OnlineResource
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.OperatesOn
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.QualitySpecification
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.ReferenceSystem
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.SecurityConstraints
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.ServiceOperation
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.TemporalExtent
import no.kartverket.geonorge.kartkatalog.integrations.geonetwork.model.Thumbnail
import org.w3c.dom.Document
import org.w3c.dom.Node
import org.w3c.dom.NodeList
import java.io.InputStream
import javax.xml.namespace.NamespaceContext
import javax.xml.parsers.DocumentBuilderFactory
import javax.xml.xpath.XPath
import javax.xml.xpath.XPathConstants
import javax.xml.xpath.XPathFactory

object MetadataParser {
    fun parse(input: InputStream): MetadataRecord = Parser(metadataNodes(input).first()).parse()

    /** Parses every gmd:MD_Metadata in the document, e.g. a CSW GetRecordsResponse. */
    fun parseAll(input: InputStream): List<MetadataRecord> = metadataNodes(input).map { Parser(it).parse() }

    private fun metadataNodes(input: InputStream): List<Node> {
        val factory = DocumentBuilderFactory.newInstance().also { it.isNamespaceAware = true }
        val doc: Document = factory.newDocumentBuilder().parse(input)
        val xpath = XPathFactory.newInstance().newXPath().also { it.namespaceContext = isoNamespaceContext }
        val nodes = xpath.evaluate("//gmd:MD_Metadata", doc, XPathConstants.NODESET) as NodeList
        if (nodes.length <= 1) return (0 until nodes.length).map { nodes.item(it) }
        // JDK XPath cost scales with the size of the owning document, so give each record its own
        // document. Without this, parsing 100 MET records takes ~45 s instead of well under a second.
        val builder = factory.newDocumentBuilder()
        return (0 until nodes.length).map { i ->
            builder.newDocument().let { own -> own.appendChild(own.importNode(nodes.item(i), true)) }
        }
    }

    private class Parser(
        private val md: Node,
    ) {
        private val xpath: XPath =
            XPathFactory.newInstance().newXPath().also { it.namespaceContext = isoNamespaceContext }

        fun parse(): MetadataRecord {
            val idInfo = md.node("gmd:identificationInfo/*")
            val titleNode = idInfo?.node("gmd:citation/gmd:CI_Citation/gmd:title")
            val resourceIdentifier = idInfo?.node("gmd:citation/gmd:CI_Citation/gmd:identifier/*")
            return MetadataRecord(
                uuid = md.text("gmd:fileIdentifier/gco:CharacterString") ?: "",
                parentIdentifier = md.text("gmd:parentIdentifier/gco:CharacterString"),
                language = md.attr("gmd:language/gmd:LanguageCode", "codeListValue") ?: "",
                characterSet =
                    md.attr("gmd:characterSet/gmd:MD_CharacterSetCode", "codeListValue"),
                hierarchyLevel =
                    md.attr("gmd:hierarchyLevel/gmd:MD_ScopeCode", "codeListValue") ?: "",
                hierarchyLevelName = md.text("gmd:hierarchyLevelName/gco:CharacterString"),
                metadataStandard = md.text("gmd:metadataStandardName/gco:CharacterString"),
                metadataStandardVersion =
                    md.text("gmd:metadataStandardVersion/gco:CharacterString"),
                dateStamp =
                    md.text("gmd:dateStamp/gco:Date")
                        ?: md.text("gmd:dateStamp/gco:DateTime")
                        ?: "",
                // Some harvested records (e.g. from MET) have an empty <gmd:contact/>.
                metadataContact =
                    md.node("gmd:contact/gmd:CI_ResponsibleParty")?.let(::parseContact)
                        ?: Contact(role = "pointOfContact"),
                referenceSystems = parseReferenceSystems(),
                extensionResources = parseExtensionResources(),
                applicationSchemaInfos = parseApplicationSchemaInfos(),
                title = titleNode?.preferredText(anchorExpr = "gmx:Anchor") ?: "",
                abstract = idInfo?.node("gmd:abstract")?.preferredText(),
                englishTitle = titleNode?.englishText(),
                englishAbstract = idInfo?.node("gmd:abstract")?.englishText(),
                englishSpecificUsage =
                    idInfo
                        ?.node("gmd:resourceSpecificUsage/gmd:MD_Usage/gmd:specificUsage")
                        ?.englishText(),
                purpose = idInfo?.node("gmd:purpose")?.preferredText(),
                englishPurpose = idInfo?.node("gmd:purpose")?.englishText(),
                status = idInfo?.attr("gmd:status/gmd:MD_ProgressCode", "codeListValue"),
                maintenanceFrequency =
                    idInfo?.attr(
                        "gmd:resourceMaintenance/gmd:MD_MaintenanceInformation" +
                            "/gmd:maintenanceAndUpdateFrequency/gmd:MD_MaintenanceFrequencyCode",
                        "codeListValue",
                    ),
                resolutionScale = parseResolutionScale(idInfo),
                specificUsage =
                    idInfo
                        ?.node(
                            "gmd:resourceSpecificUsage/gmd:MD_Usage" +
                                "/gmd:specificUsage",
                        )?.preferredText(),
                supplementalDescription = idInfo?.node("gmd:supplementalInformation")?.preferredText(),
                englishSupplementalDescription = idInfo?.node("gmd:supplementalInformation")?.englishText(),
                processHistory = md.node(LINEAGE_STATEMENT)?.preferredText(),
                englishProcessHistory = md.node(LINEAGE_STATEMENT)?.englishText(),
                contacts =
                    idInfo
                        ?.nodes("gmd:pointOfContact/gmd:CI_ResponsibleParty")
                        ?.map { parseContact(it) }
                        ?: emptyList(),
                dates =
                    idInfo
                        ?.nodes("gmd:citation/gmd:CI_Citation/gmd:date/gmd:CI_Date")
                        ?.map { parseDate(it) }
                        ?: emptyList(),
                thumbnails =
                    idInfo
                        ?.nodes("gmd:graphicOverview/gmd:MD_BrowseGraphic")
                        ?.map { parseThumbnail(it) }
                        ?: emptyList(),
                keywordGroups =
                    idInfo
                        ?.nodes("gmd:descriptiveKeywords/gmd:MD_Keywords")
                        ?.map {
                            parseKeywordGroup(
                                it,
                                md.attr("gmd:language/gmd:LanguageCode", "codeListValue") == "eng",
                            )
                        }
                        ?: emptyList(),
                legalConstraints = parseLegalConstraints(idInfo),
                securityConstraints = parseSecurityConstraints(idInfo),
                boundingBox = parseBoundingBox(idInfo),
                temporalExtents = parseTemporalExtents(idInfo),
                cloudCoverPercentage =
                    md.text("gmd:contentInfo//gmd:cloudCoverPercentage/gco:Real")?.toDoubleOrNull(),
                resourceIdentifierCode = resourceIdentifier?.let(::identifierCode),
                resourceIdentifierCodeSpace = resourceIdentifier?.let(::identifierCodeSpace),
                resourceLanguages =
                    idInfo
                        ?.nodes("gmd:language")
                        ?.mapNotNull { lang ->
                            lang.attr("gmd:LanguageCode", "codeListValue")
                                ?: lang.text("gco:CharacterString")
                        }
                        ?: emptyList(),
                topicCategories =
                    idInfo
                        ?.nodes("gmd:topicCategory/gmd:MD_TopicCategoryCode")
                        ?.mapNotNull { it.textContent.trim().takeIf { s -> s.isNotEmpty() } }
                        ?: emptyList(),
                spatialRepresentationTypes =
                    idInfo
                        ?.nodes(
                            "gmd:spatialRepresentationType" +
                                "/gmd:MD_SpatialRepresentationTypeCode",
                        )?.mapNotNull { it.attr("codeListValue") }
                        ?: emptyList(),
                aggregateDataSetIdentifiers = parseAggregateDataSetIdentifiers(idInfo),
                distributionInfo = parseDistributionInfo(),
                qualitySpecifications = parseQualitySpecifications(),
                dataQualityMeasures = parseDataQualityMeasures(),
                serviceType = idInfo?.text("srv:serviceType/gco:LocalName"),
                serviceTypeVersion =
                    idInfo?.text("srv:serviceTypeVersion/gco:CharacterString"),
                couplingType =
                    idInfo?.attr("srv:couplingType/srv:SV_CouplingType", "codeListValue"),
                orderingInstructions =
                    idInfo?.text(
                        "srv:accessProperties/gmd:MD_StandardOrderProcess" +
                            "/gmd:orderingInstructions/gco:CharacterString",
                    ),
                serviceOperations = parseServiceOperations(idInfo),
                operatesOn =
                    idInfo
                        ?.nodes("srv:operatesOn")
                        ?.map { node ->
                            OperatesOn(
                                uuidref = node.attr("uuidref") ?: "",
                                href = node.attr("xlink:href"),
                            )
                        }
                        ?: emptyList(),
            )
        }

        private fun parseReferenceSystems(): List<ReferenceSystem> =
            md
                .nodes(
                    "gmd:referenceSystemInfo/gmd:MD_ReferenceSystem" +
                        "/gmd:referenceSystemIdentifier/gmd:RS_Identifier",
                ).map { rs ->
                    val anchor = rs.node("gmd:code/gmx:Anchor")
                    ReferenceSystem(
                        code =
                            anchor?.textContent?.trim()
                                ?: rs.text("gmd:code/gco:CharacterString")
                                ?: "",
                        codeSpace = anchor?.attr("xlink:href"),
                    )
                }

        // Every aggregateDataSetIdentifier is treated as a related dataset regardless of associationType
        // (in practice these are "crossReference").
        private fun parseAggregateDataSetIdentifiers(idInfo: Node?): List<String> =
            idInfo
                ?.nodes("gmd:aggregationInfo/gmd:MD_AggregateInformation/gmd:aggregateDataSetIdentifier/*")
                ?.mapNotNull { identifierCode(it)?.takeIf { code -> code.isNotBlank() } }
                ?.distinct()
                ?: emptyList()

        private fun identifierCode(identifier: Node): String? =
            identifier
                .node("gmd:code/gmx:Anchor")
                ?.textContent
                ?.trim()
                ?.takeIf { it.isNotEmpty() }
                ?: identifier.text("gmd:code/gco:CharacterString")

        // Falls back to the Anchor href minus the code when no explicit codeSpace is given.
        private fun identifierCodeSpace(identifier: Node): String? =
            identifier.text("gmd:codeSpace/gco:CharacterString")
                ?: identifier.attr("gmd:code/gmx:Anchor", "xlink:href")?.let { href ->
                    identifierCode(identifier)
                        ?.let { code -> href.removeSuffix(code).trimEnd('/') }
                        ?.takeIf { it.isNotEmpty() }
                }

        private fun parseExtensionResources(): List<ExtensionResource> =
            md
                .nodes(
                    "gmd:metadataExtensionInfo/gmd:MD_MetadataExtensionInformation" +
                        "/gmd:extensionOnLineResource/gmd:CI_OnlineResource",
                ).map { or ->
                    ExtensionResource(
                        applicationProfile =
                            or.text("gmd:applicationProfile/gco:CharacterString") ?: "",
                        url = or.text("gmd:linkage/gmd:URL"),
                        name = or.node("gmd:name")?.preferredText(),
                        nameEnglish =
                            or.text(
                                "gmd:name/gmd:PT_FreeText/gmd:textGroup" +
                                    "/gmd:LocalisedCharacterString",
                            ),
                        protocol = or.text("gmd:protocol/gco:CharacterString"),
                    )
                }

        private fun parseApplicationSchemaInfos(): List<ApplicationSchemaInfo> =
            md
                .nodes("gmd:applicationSchemaInfo/gmd:MD_ApplicationSchemaInformation")
                .map { schema ->
                    ApplicationSchemaInfo(
                        name =
                            schema.text(
                                "gmd:name/gmd:CI_Citation/gmd:title/gco:CharacterString",
                            ),
                        schemaLanguage = schema.text("gmd:schemaLanguage/gco:CharacterString"),
                        constraintLanguage =
                            schema.text("gmd:constraintLanguage/gco:CharacterString"),
                    )
                }

        private fun parseContact(node: Node): Contact =
            Contact(
                name = node.text("gmd:individualName/gco:CharacterString"),
                organization = node.node("gmd:organisationName")?.preferredText(),
                organizationEnglish =
                    node.text(
                        "gmd:organisationName/gmd:PT_FreeText/gmd:textGroup" +
                            "/gmd:LocalisedCharacterString",
                    ),
                positionName = node.text("gmd:positionName/gco:CharacterString"),
                email =
                    node.text(
                        "gmd:contactInfo/gmd:CI_Contact/gmd:address" +
                            "/gmd:CI_Address/gmd:electronicMailAddress/gco:CharacterString",
                    ),
                role = node.attr("gmd:role/gmd:CI_RoleCode", "codeListValue") ?: "",
            )

        private fun parseDate(node: Node): MetadataDate =
            MetadataDate(
                date = node.text("gmd:date/gco:Date") ?: node.text("gmd:date/gco:DateTime") ?: "",
                type = node.attr("gmd:dateType/gmd:CI_DateTypeCode", "codeListValue") ?: "",
            )

        private fun parseThumbnail(node: Node): Thumbnail =
            Thumbnail(
                url = node.text("gmd:fileName/gco:CharacterString") ?: "",
                type = node.text("gmd:fileDescription/gco:CharacterString"),
            )

        private fun parseKeywordGroup(
            node: Node,
            englishMetadata: Boolean,
        ): KeywordGroup {
            val keywords =
                node.nodes("gmd:keyword").map { kw ->
                    val anchor = kw.node("gmx:Anchor")
                    val value = kw.preferredText(anchorExpr = "gmx:Anchor") ?: ""
                    val href = anchor?.attr("xlink:href")
                    // Like legacy: only an English localization counts, or the main text for English metadata.
                    val english = if (englishMetadata) value.takeIf { it.isNotEmpty() } else kw.englishText()
                    Keyword(value = value, englishValue = english, href = href)
                }
            val thesaurusTitleNode = node.node("gmd:thesaurusName/gmd:CI_Citation/gmd:title")
            val thesaurusAnchor = thesaurusTitleNode?.node("gmx:Anchor")
            val thesaurus =
                thesaurusAnchor?.textContent?.trim()?.takeIf { it.isNotEmpty() }
                    ?: thesaurusTitleNode?.text("gco:CharacterString")
            return KeywordGroup(
                type = node.attr("gmd:type/gmd:MD_KeywordTypeCode", "codeListValue"),
                thesaurus = thesaurus,
                thesaurusHref = thesaurusAnchor?.attr("xlink:href"),
                keywords = keywords,
            )
        }

        private fun parseLegalConstraints(idInfo: Node?): LegalConstraints? {
            if (idInfo == null) return null
            var accessConstraints: String? = null
            var useConstraints: String? = null
            val useLimitations = mutableListOf<String>()
            val englishUseLimitations = mutableListOf<String>()
            var otherConstraintsLink: String? = null
            var otherConstraintsLinkText: String? = null
            var otherConstraintsAccess: String? = null
            var otherConstraintsAccessText: String? = null
            var otherConstraintsAccessCode: String? = null

            idInfo.nodes("gmd:resourceConstraints/gmd:MD_Constraints").forEach { c ->
                c.nodes("gmd:useLimitation").forEach { n ->
                    n.preferredText()?.let { useLimitations.add(it) }
                    n.englishText()?.let { englishUseLimitations.add(it) }
                }
            }
            idInfo.nodes("gmd:resourceConstraints/gmd:MD_LegalConstraints").forEach { c ->
                val ac = c.attr("gmd:accessConstraints/gmd:MD_RestrictionCode", "codeListValue")
                val uc = c.attr("gmd:useConstraints/gmd:MD_RestrictionCode", "codeListValue")
                val anchor = c.node("gmd:otherConstraints/gmx:Anchor")
                if (ac != null) {
                    accessConstraints = ac
                    otherConstraintsAccess = anchor?.attr("xlink:href")
                    otherConstraintsAccessText = anchor?.textContent?.trim()?.takeIf { it.isNotEmpty() }
                    otherConstraintsAccessCode =
                        c
                            .nodes("gmd:otherConstraints/gco:CharacterString")
                            .map { it.textContent.trim() }
                            .firstOrNull { it in ACCESS_CODES }
                }
                if (uc != null) {
                    useConstraints = uc
                    otherConstraintsLink = anchor?.attr("xlink:href")
                    otherConstraintsLinkText =
                        anchor?.textContent?.trim()?.takeIf { it.isNotEmpty() }
                }
            }

            if (accessConstraints == null && useConstraints == null && useLimitations.isEmpty()) {
                return null
            }
            return LegalConstraints(
                accessConstraints = accessConstraints,
                useConstraints = useConstraints,
                useLimitations = useLimitations,
                englishUseLimitations = englishUseLimitations,
                otherConstraintsLink = otherConstraintsLink,
                otherConstraintsLinkText = otherConstraintsLinkText,
                otherConstraintsAccess = otherConstraintsAccess,
                otherConstraintsAccessText = otherConstraintsAccessText,
                otherConstraintsAccessCode = otherConstraintsAccessCode,
            )
        }

        private fun parseSecurityConstraints(idInfo: Node?): SecurityConstraints? {
            val node =
                idInfo?.node("gmd:resourceConstraints/gmd:MD_SecurityConstraints") ?: return null
            return SecurityConstraints(
                classification =
                    node.attr("gmd:classification/gmd:MD_ClassificationCode", "codeListValue"),
                userNote = node.text("gmd:userNote/gco:CharacterString"),
            )
        }

        private fun parseBoundingBox(idInfo: Node?): BoundingBox? {
            val bb = idInfo?.node(".//gmd:EX_GeographicBoundingBox") ?: return null
            return BoundingBox(
                westBoundLongitude =
                    bb.text("gmd:westBoundLongitude/gco:Decimal")?.toDoubleOrNull() ?: return null,
                eastBoundLongitude =
                    bb.text("gmd:eastBoundLongitude/gco:Decimal")?.toDoubleOrNull() ?: return null,
                southBoundLatitude =
                    bb.text("gmd:southBoundLatitude/gco:Decimal")?.toDoubleOrNull() ?: return null,
                northBoundLatitude =
                    bb.text("gmd:northBoundLatitude/gco:Decimal")?.toDoubleOrNull() ?: return null,
            )
        }

        private fun parseTemporalExtents(idInfo: Node?): List<TemporalExtent> =
            idInfo
                ?.nodes(".//gmd:EX_TemporalExtent/gmd:extent")
                ?.mapNotNull { extent ->
                    val period = extent.node("gml:TimePeriod")
                    val instant = extent.node("gml:TimeInstant")
                    when {
                        period != null -> {
                            TemporalExtent(
                                begin = period.text("gml:beginPosition"),
                                end = period.text("gml:endPosition"),
                            )
                        }

                        instant != null -> {
                            TemporalExtent(begin = instant.text("gml:timePosition"))
                        }

                        else -> {
                            null
                        }
                    }
                }
                ?: emptyList()

        private fun parseResolutionScale(idInfo: Node?): String? {
            val denominator =
                idInfo
                    ?.node(
                        "gmd:spatialResolution/gmd:MD_Resolution" +
                            "/gmd:equivalentScale/gmd:MD_RepresentativeFraction" +
                            "/gmd:denominator/gco:Integer",
                    )?.textContent
                    ?.trim()
                    ?.takeIf { it.isNotEmpty() }
            return denominator
        }

        private fun parseDistributionInfo(): DistributionInfo? {
            val dist = md.node("gmd:distributionInfo/gmd:MD_Distribution") ?: return null
            val transferOptions =
                dist
                    .nodes("gmd:transferOptions/gmd:MD_DigitalTransferOptions")
                    .map { parseOnlineResources(it) }
            val sharedOnlineResources = transferOptions.flatten()
            val formats =
                dist.nodes("gmd:distributionFormat/gmd:MD_Format").map { f ->
                    val ownOnlineResources =
                        f
                            .nodes(
                                "gmd:formatDistributor/gmd:MD_Distributor/gmd:distributorTransf" +
                                    "erOptions/gmd:MD_DigitalTransferOptions",
                            ).flatMap { parseOnlineResources(it) }

                    val distributor = f.nodes("gmd:formatDistributor/gmd:MD_Distributor").firstOrNull()
                    val distributorTransfer =
                        distributor
                            ?.nodes("gmd:distributorTransferOptions/gmd:MD_DigitalTransferOptions")
                            ?.firstOrNull()
                    val distributorResource = distributorTransfer?.let { parseOnlineResources(it) }?.firstOrNull()

                    DistributionFormat(
                        name = f.text("gmd:name/gco:CharacterString") ?: "",
                        version = f.text("gmd:version/gco:CharacterString"),
                        onlineResources = ownOnlineResources.ifEmpty { sharedOnlineResources },
                        distributorOrganization =
                            distributor?.text(
                                "gmd:distributorContact/gmd:CI_ResponsibleParty/gmd:organisationName/gco:CharacterString",
                            ),
                        distributorFirstResource = distributorResource,
                        distributorUnitsOfDistribution =
                            distributorTransfer?.node("gmd:unitsOfDistribution")?.preferredText(),
                    )
                }
            val fallbackFormats =
                if (formats.isEmpty() && sharedOnlineResources.isNotEmpty()) {
                    listOf(DistributionFormat(name = "Nedlasting", onlineResources = sharedOnlineResources))
                } else {
                    emptyList()
                }

            return DistributionInfo(
                formats = formats + fallbackFormats,
                transferOptions = transferOptions.firstOrNull().orEmpty(),
            )
        }

        private fun parseOnlineResources(dto: Node): List<OnlineResource> {
            val unitsNode = dto.node("gmd:unitsOfDistribution")
            val units = unitsNode?.preferredText()
            val englishUnits = unitsNode?.englishText()
            return dto.nodes("gmd:onLine/gmd:CI_OnlineResource").map { or ->
                OnlineResource(
                    url = or.text("gmd:linkage/gmd:URL") ?: "",
                    protocol =
                        or.text("gmd:protocol/gco:CharacterString"),
                    name = or.node("gmd:name")?.preferredText(),
                    description =
                        or.node("gmd:description")?.preferredText(),
                    unitsOfDistribution = units,
                    englishUnitsOfDistribution = englishUnits,
                    applicationProfile =
                        or.node("gmd:applicationProfile")?.preferredText(),
                    function =
                        or.attr(
                            "gmd:function/gmd:CI_OnLineFunctionCode",
                            "codeListValue",
                        ),
                )
            }
        }

        private fun parseServiceOperations(idInfo: Node?): List<ServiceOperation> =
            idInfo
                ?.nodes("srv:containsOperations/srv:SV_OperationMetadata")
                ?.map { op ->
                    ServiceOperation(
                        operationName = op.text("srv:operationName/gco:CharacterString"),
                        dcp =
                            op.nodes("srv:DCP/srv:DCPList").mapNotNull { it.attr("codeListValue") },
                        operationDescription =
                            op.node("srv:operationDescription")?.preferredText(),
                        connectPoints =
                            op.nodes("srv:connectPoint/gmd:CI_OnlineResource").map { or ->
                                OnlineResource(
                                    url = or.text("gmd:linkage/gmd:URL") ?: "",
                                    protocol = or.text("gmd:protocol/gco:CharacterString"),
                                    name = or.node("gmd:name")?.preferredText(),
                                    description = or.node("gmd:description")?.preferredText(),
                                    applicationProfile =
                                        or.node("gmd:applicationProfile")?.preferredText(),
                                    function =
                                        or.attr(
                                            "gmd:function/gmd:CI_OnLineFunctionCode",
                                            "codeListValue",
                                        ),
                                )
                            },
                    )
                }
                ?: emptyList()

        private fun parseQualitySpecifications(): List<QualitySpecification> =
            md.nodes(".//gmd:DQ_ConformanceResult").map { result ->
                val specNode = result.node("gmd:specification")
                val titleNode = specNode?.node("gmd:CI_Citation/gmd:title")
                val title =
                    titleNode?.preferredText(anchorExpr = "gmx:Anchor") ?: ""
                val date =
                    result.text(
                        "gmd:specification/gmd:CI_Citation/gmd:date/gmd:CI_Date/gmd:date/gco:Date",
                    )
                val dateType =
                    result.attr(
                        "gmd:specification/gmd:CI_Citation/gmd:date/gmd:CI_Date" +
                            "/gmd:dateType/gmd:CI_DateTypeCode",
                        "codeListValue",
                    )
                val explanation = result.node("gmd:explanation")?.preferredText()
                val explanationEnglish =
                    result.text(
                        "gmd:explanation/gmd:PT_FreeText/gmd:textGroup/gmd:LocalisedCharacterString",
                    )
                val passNode = result.node("gmd:pass")
                val pass =
                    if (passNode?.attr("gco:nilReason") != null) {
                        null
                    } else {
                        passNode?.textContent?.trim()?.let { it == "true" }
                    }
                QualitySpecification(
                    title = title,
                    date = date,
                    dateType = dateType,
                    explanation = explanation,
                    explanationEnglish = explanationEnglish,
                    pass = pass,
                    specificationHref = specNode?.attr("xlink:href"),
                    specificationIdentifier =
                        result.text(
                            "gmd:specification/gmd:CI_Citation/gmd:identifier/gmd:MD_Identifier" +
                                "/gmd:authority/gmd:CI_Citation/gmd:title/gco:CharacterString",
                        ),
                )
            }

        private fun parseDataQualityMeasures(): List<DataQualityMeasure> =
            md.nodes(".//gmd:DQ_CompletenessOmission").map { node ->
                // Name of measure can be an Anchor or a CharacterString
                val name =
                    node.node("gmd:nameOfMeasure/gmx:Anchor")?.textContent?.trim()
                        ?: node.text("gmd:nameOfMeasure/gco:CharacterString")

                val desc = node.node("gmd:measureDescription")?.preferredText()

                // valueUnit is typically an element with xlink:href attribute
                val unit =
                    node.attr(
                        "gmd:result/gmd:DQ_QuantitativeResult/gmd:valueUnit",
                        "xlink:href",
                    )

                // value may be in a record wrapper, try the usual places
                val valueStr =
                    node.text(
                        "gmd:result/gmd:DQ_QuantitativeResult/gmd:value/gco:Record/gco:Integer",
                    ) ?: node.text("gmd:result/gmd:DQ_QuantitativeResult/gmd:value/gco:Integer")

                val value = valueStr?.toIntOrNull()

                DataQualityMeasure(
                    nameOfMeasure = name,
                    measureDescription = desc,
                    value = value,
                    valueUnit = unit,
                )
            }

        private fun XPath.node(
            expr: String,
            ctx: Any,
        ): Node? = evaluate(expr, ctx, XPathConstants.NODE) as? Node

        private fun XPath.nodes(
            expr: String,
            ctx: Any,
        ): List<Node> {
            val nl = evaluate(expr, ctx, XPathConstants.NODESET) as? NodeList ?: return emptyList()
            return (0 until nl.length).map { nl.item(it) }
        }

        private fun Node.text(expr: String): String? =
            xpath
                .node(expr, this)
                ?.textContent
                ?.trim()
                ?.takeIf { it.isNotEmpty() }

        private fun Node.englishText(
            localizedExpr: String = "gmd:PT_FreeText/gmd:textGroup/gmd:LocalisedCharacterString",
        ): String? =
            nodes(localizedExpr)
                .firstOrNull { it.attr("locale").isEnglishLocale() }
                ?.textContent
                ?.trim()
                ?.takeIf { it.isNotEmpty() }

        private fun Node.preferredText(
            baseExpr: String = "gco:CharacterString",
            localizedExpr: String = "gmd:PT_FreeText/gmd:textGroup/gmd:LocalisedCharacterString",
            anchorExpr: String? = null,
        ): String? {
            val localized =
                nodes(localizedExpr).mapNotNull { localizedNode ->
                    localizedNode
                        .textContent
                        ?.trim()
                        ?.takeIf { it.isNotEmpty() }
                        ?.let { LocalizedText(localizedNode.attr("locale"), it) }
                }

            return localized.firstOrNull { it.locale.isNorwegianLocale() }?.value
                ?: text(baseExpr)
                ?: anchorExpr?.let { text(it) }
                ?: localized.firstOrNull { !it.locale.isEnglishLocale() }?.value
                ?: localized.firstOrNull()?.value
        }

        private fun Node.node(expr: String): Node? = xpath.node(expr, this)

        private fun Node.nodes(expr: String): List<Node> = xpath.nodes(expr, this)

        private fun Node.attr(
            expr: String,
            attrName: String,
        ): String? = xpath.node(expr, this)?.attr(attrName)

        private fun Node.attr(attrName: String): String? {
            val attrs = attributes ?: return null
            if (':' in attrName) {
                val prefix = attrName.substringBefore(':')
                val local = attrName.substringAfter(':')
                val ns = isoNamespaceContext.getNamespaceURI(prefix)
                return attrs
                    .getNamedItemNS(ns, local)
                    ?.nodeValue
                    ?.trim()
                    ?.takeIf { it.isNotEmpty() }
            }
            return attrs
                .getNamedItem(attrName)
                ?.nodeValue
                ?.trim()
                ?.takeIf { it.isNotEmpty() }
        }

        private fun String?.isNorwegianLocale(): Boolean {
            val locale = this?.trim()?.removePrefix("#")?.lowercase() ?: return false
            return locale in norwegianLocales || locale.startsWith("nb-") || locale.startsWith("nn-")
        }

        private fun String?.isEnglishLocale(): Boolean {
            val locale = this?.trim()?.removePrefix("#")?.lowercase() ?: return false
            return locale in englishLocales || locale.startsWith("en-")
        }

        private data class LocalizedText(
            val locale: String?,
            val value: String,
        )

        private companion object {
            val ACCESS_CODES = setOf("no restrictions", "norway digital restricted")
            const val LINEAGE_STATEMENT =
                "gmd:dataQualityInfo/gmd:DQ_DataQuality/gmd:lineage/gmd:LI_Lineage/gmd:statement"
            private val norwegianLocales =
                setOf(
                    "locale-nor",
                    "locale-no",
                    "locale-nb",
                    "locale-nob",
                    "locale-nn",
                    "nor",
                    "no",
                    "nb",
                    "nob",
                    "nn",
                    "nno",
                )
            private val englishLocales =
                setOf("locale-eng", "locale-en", "eng", "en")
        }
    }
}

private val isoNamespaceContext: NamespaceContext =
    object : NamespaceContext {
        private val ns =
            mapOf(
                "csw" to "http://www.opengis.net/cat/csw/2.0.2",
                "gmd" to "http://www.isotc211.org/2005/gmd",
                "gco" to "http://www.isotc211.org/2005/gco",
                "gmx" to "http://www.isotc211.org/2005/gmx",
                "srv" to "http://www.isotc211.org/2005/srv",
                "xlink" to "http://www.w3.org/1999/xlink",
                "gml" to "http://www.opengis.net/gml/3.2",
            )

        override fun getNamespaceURI(prefix: String) = ns[prefix] ?: ""

        override fun getPrefix(uri: String) = ns.entries.firstOrNull { it.value == uri }?.key

        override fun getPrefixes(uri: String) = listOfNotNull(getPrefix(uri)).iterator()
    }
