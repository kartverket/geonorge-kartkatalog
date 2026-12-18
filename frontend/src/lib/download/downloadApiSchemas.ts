import { z } from "zod";

// Kun for serverkode: skjemaer og typer for svarene fra nedlastings-API-et.

export const CapabilitiesSchema = z.object({
  supportsPolygonSelection: z.boolean().default(false),
  supportsDownloadBundling: z.boolean().default(false),
  deliveryNotificationByEmail: z.boolean().default(false),
  accessConstraintRequiredRole: z.string().nullish(),
  mapSelectionLayer: z.string().nullish(),
  // Oppgis i km², og bare når datasettet støtter polygon
  maxArea: z.number().nullish(),
  _links: z
    .array(z.object({ href: z.string().nullish(), rel: z.string().nullish() }))
    .nullish(),
});

export type DownloadApiCapabilities = z.infer<typeof CapabilitiesSchema>;

const FormatOptionSchema = z.object({ name: z.string() });

export const ProjectionCodelistEntrySchema = z.object({
  code: z.string(),
  name: z.string(),
  codespace: z.string().nullish(),
  formats: z.array(FormatOptionSchema).nullish(),
});

export type DownloadApiProjectionCodelistEntry = z.infer<
  typeof ProjectionCodelistEntrySchema
>;

export const AreaCodelistEntrySchema = z.object({
  type: z.string().nullish(),
  name: z.string(),
  code: z.string(),
  projections: z.array(ProjectionCodelistEntrySchema).nullish(),
  formats: z.array(FormatOptionSchema).nullish(),
});

export type DownloadApiAreaCodelistEntry = z.infer<
  typeof AreaCodelistEntrySchema
>;

export const FormatCodelistEntrySchema = z.object({
  name: z.string(),
  projections: z.array(z.object({ code: z.string() })).nullish(),
});

export type DownloadApiFormatCodelistEntry = z.infer<
  typeof FormatCodelistEntrySchema
>;

const OrderReceiptFileSchema = z.object({
  status: z.string().nullish(),
  downloadUrl: z.string().nullish(),
  name: z.string().nullish(),
  areaName: z.string().nullish(),
  projectionName: z.string().nullish(),
  format: z.string().nullish(),
  metadataUuid: z.string().nullish(),
  metadataName: z.string().nullish(),
  fileId: z.string().nullish(),
  isRestricted: z.boolean().nullish(),
});

export const OrderReceiptSchema = z.object({
  referenceNumber: z.string().nullish(),
  files: z.array(OrderReceiptFileSchema).nullish(),
});

export type DownloadApiOrderReceipt = z.infer<typeof OrderReceiptSchema>;
export type DownloadApiOrderReceiptFile = z.infer<
  typeof OrderReceiptFileSchema
>;

export type DownloadApiOrderLine = {
  metadataUuid: string;
  areas: { code: string; name: string; type: string | null }[];
  projections: { code: string; name: string; codespace: string | null }[];
  formats: { name: string }[];
  usagePurpose: string[];
  coordinates?: string;
};

export type DownloadApiOrder = {
  email: string;
  usageGroup: string;
  softwareClient: string;
  orderLines: DownloadApiOrderLine[];
};
