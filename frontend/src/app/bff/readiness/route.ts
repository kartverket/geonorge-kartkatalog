import { connection, NextResponse } from "next/server";
import { getSearchResults } from "@/app/api";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

const MIN_CHECK_DURATION = 5000;

const checks: Record<string, () => Promise<unknown>> = {
  search: () => getSearchResults({}),
  sitemap: async () => {
    const entries = await sitemap();
    if (entries.length === 0) throw new Error("Sitemap is empty");
    return entries;
  },
  robots: async () => {
    const result = robots();
    if (!result.sitemap) throw new Error("Robots is missing sitemap");
    return result;
  },
};

export async function GET() {
  await connection();
  const [results] = await Promise.all([
    Promise.allSettled(
      Object.values(checks).map(async (check) => {
        if (!(await check())) throw new Error("Check returned no result");
      }),
    ),
    new Promise((resolve) => setTimeout(resolve, MIN_CHECK_DURATION)),
  ]);
  const failed = Object.keys(checks).filter(
    (_, index) => results[index].status === "rejected",
  );

  if (failed.length > 0) {
    return NextResponse.json(
      { status: "not-ready", error: `Failed checks: ${failed.join(", ")}` },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  return NextResponse.json(
    { status: "ready", timestamp: new Date().toISOString() },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
