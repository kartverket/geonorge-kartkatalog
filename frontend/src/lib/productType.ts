import type { Dictionary } from "@/lib/i18n/dictionary";

// TODO: dette er vel nå mer dictionaries-mat
export function getProductTypeString(
  hierarchyLevel: string | null | undefined,
  labels?: Dictionary["productTypes"],
): string {
  switch (hierarchyLevel) {
    case "dataset":
      return labels?.dataset ?? "Datasett";
    case "series":
      return labels?.series ?? "Datasettserie";
    case "service":
      return labels?.service ?? "Tjeneste";
    case "servicelayer":
      return labels?.servicelayer ?? "Tjenestelag";
    case "software":
      return labels?.software ?? "Applikasjon";
    default:
      return labels?.default ?? "Produkt";
  }
}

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
