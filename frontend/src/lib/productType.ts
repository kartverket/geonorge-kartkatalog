// TODO: dette kan vel også flyttes til dictionaries nå
export function getProductTypeDefiniteString(
  hierarchyLevel: string | null | undefined,
): string {
  switch (hierarchyLevel) {
    case "dataset":
      return "datasettet";
    case "series":
      return "datasettserien";
    case "service":
      return "tjenesten";
    case "servicelayer":
      return "tjenestelaget";
    case "software":
      return "applikasjonen";
    default:
      return "produktet";
  }
}
