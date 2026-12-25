import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cron-auth";
import { isDatabaseConfigured } from "@/lib/db";
import { runPaperLog } from "@/lib/paper-trades/job";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ status: "skipped", reason: "no_database" });
  }
  try {
    const result = await runPaperLog();
    console.log("Paper-trade log", JSON.stringify(result));
    // Shows up as a failed run in Vercel. The next run catches up.
    const failed = result.status === "skipped" && result.reason === "prices_not_ready";
    return NextResponse.json(result, { status: failed ? 503 : 200 });
  } catch (error) {
    console.error("Paper-trade log failed", error);
    return NextResponse.json({ error: "The paper-trade log could not be updated." }, { status: 500 });
  }
}
