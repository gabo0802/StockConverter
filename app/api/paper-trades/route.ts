import { NextResponse } from "next/server";
import { getPaperLog } from "@/lib/paper-trades/report";
import { enforceRateLimit } from "@/lib/security";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const rateLimit = enforceRateLimit(request, "paper-trades");
  if (!rateLimit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  try {
    const log = await getPaperLog();
    // The log changes once a day, so visitors share a copy instead of waking the database each time.
    const headers: HeadersInit = log.state === "ready" ? { "Cache-Control": "public, max-age=0, s-maxage=300" } : {};
    return NextResponse.json(log, { headers });
  } catch (error) {
    console.error("Paper-trade log could not be read", error);
    return NextResponse.json({ error: "Unable to load the paper-trade log right now." }, { status: 502 });
  }
}
