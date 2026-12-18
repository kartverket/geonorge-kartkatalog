import { z } from "zod";

export const DownloadProjectionSchema = z.object({
  code: z.string(),
  name: z.string(),
  codespace: z.string().nullable(),
});

export const DownloadFormatOptionSchema = z.object({
  name: z.string(),
});

export const DownloadProjectionOptionSchema = DownloadProjectionSchema.extend({
  formats: z.array(DownloadFormatOptionSchema),
});

export const DownloadAreaSchema = z.object({
  code: z.string(),
  name: z.string(),
  type: z.string().nullable(),
});

export const DownloadAreaOptionSchema = z.object({
  area: DownloadAreaSchema,
  projections: z.array(DownloadProjectionOptionSchema),
});

export const DownloadOptionsSchema = z.object({
  areas: z.array(DownloadAreaOptionSchema),
  polygonProjections: z
    .array(DownloadProjectionOptionSchema)
    .nullable()
    .default(null),
  supportsPolygonSelection: z.boolean().default(false),
  deliveryNotificationByEmail: z.boolean().default(false),
  gridSelectionLayer: z.string().nullable().default(null),
  maxAreaKm2: z.number().nullable().default(null),
});

export type DownloadOptions = z.infer<typeof DownloadOptionsSchema>;
export type DownloadFormatOption = z.infer<typeof DownloadFormatOptionSchema>;
export type DownloadProjectionOption = z.infer<
  typeof DownloadProjectionOptionSchema
>;

export function parseDownloadOptions(body: unknown): DownloadOptions {
  const res = DownloadOptionsSchema.safeParse(body);
  if (!res.success) {
    throw new Error("Invalid download options from server", {
      cause: res.error,
    });
  }
  return res.data;
}

const DownloadOrderFileSchema = z.object({
  status: z.string(),
  downloadUrl: z.string().nullable(),
  name: z.string().nullable(),
  areaName: z.string().nullable(),
  projectionName: z.string().nullable(),
  format: z.string().nullable(),
  metadataUuid: z.string().nullable(),
  metadataName: z.string().nullable(),
});

// Klienten slår opp teksten for feilkoden i ordboken
export const DownloadOrderFailureCodeSchema = z.enum([
  "generic",
  "accessDenied",
  "sessionExpired",
]);

export type DownloadOrderFailureCode = z.infer<
  typeof DownloadOrderFailureCodeSchema
>;

const DownloadOrderGroupResultSchema = z.object({
  status: z.enum(["ordered", "failed"]),
  files: z.array(DownloadOrderFileSchema),
  metadataUuids: z.array(z.string()),
  failureCode: DownloadOrderFailureCodeSchema.nullable(),
});

export const DownloadOrderResultSchema = z.object({
  orders: z.array(DownloadOrderGroupResultSchema),
});

export type DownloadOrderResult = z.infer<typeof DownloadOrderResultSchema>;

export function parseDownloadOrderResult(body: unknown): DownloadOrderResult {
  const res = DownloadOrderResultSchema.safeParse(body);
  if (!res.success) {
    throw new Error("Invalid download order result from server", {
      cause: res.error,
    });
  }
  return res.data;
}

export const DownloadOrderAreaInputSchema = z
  .object({
    code: z.string().min(1),
    name: z.string().min(1),
    type: z.string().nullable(),
  })
  .strict();

export const DownloadOrderProjectionInputSchema = z
  .object({
    code: z.string().min(1),
    name: z.string().min(1),
    codespace: z.string().nullable(),
  })
  .strict();

export const DownloadOrderFormatInputSchema = z
  .object({
    name: z.string().min(1),
  })
  .strict();

export const DownloadOrderItemInputSchema = z
  .object({
    uuid: z.string().min(1),
    areas: z.array(DownloadOrderAreaInputSchema).min(1),
    projections: z.array(DownloadOrderProjectionInputSchema).min(1),
    formats: z.array(DownloadOrderFormatInputSchema).min(1),
    coordinates: z.string().min(1).optional(),
  })
  .strict();

const DownloadOrderRequestItemSchema = DownloadOrderItemInputSchema.extend({
  usagePurpose: z.array(z.string().min(1)).min(1),
}).strict();

export const DownloadOrderEmailSchema = z.string().email();

export const DownloadOrderRequestSchema = z
  .object({
    email: DownloadOrderEmailSchema.optional(),
    usageGroup: z.string().min(1),
    items: z.array(DownloadOrderRequestItemSchema).min(1),
  })
  .strict();

export type DownloadOrderAreaInput = z.infer<
  typeof DownloadOrderAreaInputSchema
>;
export type DownloadOrderProjectionInput = z.infer<
  typeof DownloadOrderProjectionInputSchema
>;
export type DownloadOrderItemInput = z.infer<
  typeof DownloadOrderItemInputSchema
>;
export type DownloadOrderRequest = z.infer<typeof DownloadOrderRequestSchema>;

export function parseDownloadOrderRequest(body: unknown): DownloadOrderRequest {
  return DownloadOrderRequestSchema.parse(body);
}

// value er kodeverdien som sendes til nedlastings-API-et, label er språktilpasset visningstekst
const RegisterCodeListValueSchema = z.object({
  value: z.string(),
  label: z.string(),
});

export type RegisterCodeListValue = z.infer<typeof RegisterCodeListValueSchema>;

export const DownloadInsightGroupsSchema = z.object({
  formal: z.array(RegisterCodeListValueSchema),
  brukergrupper: z.array(RegisterCodeListValueSchema),
});

export type DownloadInsightGroups = z.infer<typeof DownloadInsightGroupsSchema>;

// Statusen er oversatt når kodelisten hentes på engelsk
const VALID_REGISTER_STATUSES = new Set(["Gyldig", "Valid"]);

const RegisterCodeListSchema = z.object({
  containeditems: z
    .array(
      z.object({
        label: z.string(),
        codevalue: z.string().nullish(),
        status: z.string().nullish(),
      }),
    )
    .default([]),
});

/** Gyldige verdier fra en kodeliste i registeret, unike på kodeverdi. */
export function parseRegisterCodeListValues(
  body: unknown,
): RegisterCodeListValue[] {
  const valuesByCode = new Map<string, RegisterCodeListValue>();
  for (const item of RegisterCodeListSchema.parse(body).containeditems) {
    if (!item.codevalue || !VALID_REGISTER_STATUSES.has(item.status ?? "")) {
      continue;
    }
    if (!valuesByCode.has(item.codevalue)) {
      valuesByCode.set(item.codevalue, {
        value: item.codevalue,
        label: item.label,
      });
    }
  }
  return [...valuesByCode.values()];
}
