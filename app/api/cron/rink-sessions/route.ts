import { revalidatePath } from "next/cache";
import { getRepo } from "@/lib/repo";
import { runRinkScrape } from "@/lib/rink-scrape";

// Reading every rink feed takes a few seconds per rink.
export const maxDuration = 60;

/** Daily rink schedule refresh (vercel.json crons). Vercel sends the CRON_SECRET as a bearer token. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const results = await runRinkScrape(await getRepo());
  revalidatePath("/");
  return Response.json({
    ok: results.filter((row) => row.status === "ok").length,
    results,
  });
}
