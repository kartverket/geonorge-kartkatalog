import { z } from "zod";
import { accessState, hierarchyLevel } from "@/lib/schemas/common";

const SearchFacetValueSchema = z.object({
  name: z.string(),
  label: z.string().nullable(),
  category: z.string().nullable(),
  count: z.number(),
});

const SearchFacetSchema = z.object({
  facetField: z.string(),
  label: z.string().nullable(),
  values: z.array(SearchFacetValueSchema),
});

export const DownloadItemSchema = z.object({
  accessType: z.string(),
  distributionUrl: z.string().nullable(),
  name: z.string(),
  organizationName: z.string().nullable(),
  uuid: z.string(),
});

const SearchResultItemSchema = z.object({
  uuid: z.string(),
  title: z.string(),
  organization: z.string().nullable(),
  // TODO: kan typeTranslated fjernes?
  typeTranslated: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  distributionUrl: z.string().nullable(),
  distributionProtocol: z.string().nullable(),
  getCapabilitiesUrl: z.string().nullable(),
  showMapLink: z.boolean(),
  mapCapabilitiesUrl: z.string().nullable(),
  accessState: z.enum(accessState).nullable(),
  hierarchyLevel: z.enum(hierarchyLevel).nullable(),
  seriesType: z.string().nullable(),
  downloadableSeriesMembers: z.array(DownloadItemSchema).nullable(),
  thematicSeriesDownloadItem: DownloadItemSchema.nullable().default(null),
  fileDownloadUrl: z.string().nullable().default(null),
});

export const SearchResultSchema = z.object({
  numFound: z.number(),
  limit: z.number(),
  offset: z.number(),
  results: z.array(SearchResultItemSchema),
  facets: z.array(SearchFacetSchema).default([]),
  type: z.string(),
});

export type SearchResult = z.infer<typeof SearchResultSchema>;
export type DownloadItem = z.infer<typeof DownloadItemSchema>;

export function parseSearchResult(body: unknown): SearchResult {
  const res = SearchResultSchema.safeParse(body);
  if (!res.success) {
    throw new Error("Invalid search result from server", {
      cause: res.error,
    });
  }

  return res.data;
}
