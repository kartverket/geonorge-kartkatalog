import { z } from "zod";
import { bffPath } from "@/lib/basePath";

const DownloadAccessSchema = z.object({
  access: z.enum(["allowed", "denied", "unknown"]),
});

export type DownloadAccess = z.infer<typeof DownloadAccessSchema>["access"];

/** Spør BFF om brukeren har rolle til å laste ned datasettet. Feil gir "unknown". */
export async function fetchDownloadAccess(
  uuid: string,
): Promise<DownloadAccess> {
  try {
    const response = await fetch(
      `${bffPath}/download/order-restricted/can-order/${encodeURIComponent(uuid)}`,
      { cache: "no-store" },
    );
    if (!response.ok) return "unknown";
    const parsed = DownloadAccessSchema.safeParse(await response.json());
    return parsed.success ? parsed.data.access : "unknown";
  } catch {
    return "unknown";
  }
}
