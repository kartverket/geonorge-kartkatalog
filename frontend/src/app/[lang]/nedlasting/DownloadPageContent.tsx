import { connection } from "next/server";
import { getLocale } from "@/app/[lang]/dictionaries";
import { getDownloadInsightGroups } from "@/app/api";
import { DownloadPageContentClient } from "./DownloadPageContentClient";

export async function DownloadPageContent() {
  await connection();
  const insightGroups = await getDownloadInsightGroups(await getLocale());

  return <DownloadPageContentClient insightGroups={insightGroups} />;
}
