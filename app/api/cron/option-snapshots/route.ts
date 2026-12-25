import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cron-auth";
import { isDatabaseConfigured } from "@/lib/db";
import { recordOptionSnapshots } from "@/lib/option-study/recorder";

export const runtime = "nodejs";
export const maxDuration = 120;

/*
 * Scheduled twice each weekday in vercel.json. 16:00 UTC is 11 AM or noon in New York, inside market
 * hours all year and before a 1 PM early close. 19:00 UTC only fills in whatever the first run missed,
 * because Vercel does not retry.
 */
export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL is not set." }, { status: 503 });
  }

  try {
    const result = await recordOptionSnapshots();
    // Any gap shows up as an error in Vercel's logs. What was fetched is already saved.
    return NextResponse.json(result, { status: result.failures.length > 0 ? 500 : 200 });
  } catch (error) {
    console.error("Option snapshot run failed", error);
    return NextResponse.json({ error: "Option snapshot run failed." }, { status: 500 });
  }
}
