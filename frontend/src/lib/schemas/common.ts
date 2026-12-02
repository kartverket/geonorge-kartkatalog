export const accessState = ["restricted", "open", "protected"] as const;
export const hierarchyLevel = [
  "dataset",
  "service",
  "servicelayer",
  "software",
  "series",
] as const;
export type AccessState = (typeof accessState)[number];
export type HierarchyLevel = (typeof hierarchyLevel)[number];
