import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/security";
import { getSwingBoard } from "@/lib/swing/service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const rateLimit = enforceRateLimit(request, "swing");
  if (!rateLimit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  try {
    return NextResponse.json(await getSwingBoard());
  } catch (error) {
    console.error("Swing route failed", error);
    return NextResponse.json({ error: "Unable to load swing setups right now." }, { status: 502 });
  }
}
