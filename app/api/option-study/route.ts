import { NextResponse } from "next/server";
import { getOptionStudyStatus } from "@/lib/option-study/status";
import { enforceRateLimit } from "@/lib/security";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const rateLimit = enforceRateLimit(request, "option-study");
  if (!rateLimit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  try {
    // Changes once a day, so let Vercel answer most visits without waking the database.
    return NextResponse.json(await getOptionStudyStatus(), {
      headers: { "Cache-Control": "public, max-age=0, s-maxage=1800" },
    });
  } catch (error) {
    console.error("Option study route failed", error);
    return NextResponse.json({ error: "Unable to load the option study right now." }, { status: 502 });
  }
}
