import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cron-auth";
import { isDatabaseConfigured } from "@/lib/db";
import { runPaperLog } from "@/lib/paper-trades/job";
import { sendReminders } from "@/lib/reminders/job";

export const runtime = "nodejs";
export const maxDuration = 60;

/** The log is already saved by now, so an email problem is reported without undoing it. */
async function emailReminders() {
  try {
    return await sendReminders();
  } catch (error) {
    console.error("Reminder emails failed", error);
    return { status: "error" as const };
  }
}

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
    if (result.status === "skipped") {
      // Shows up as a failed run in Vercel. The next run catches up.
      return NextResponse.json(result, { status: result.reason === "prices_not_ready" ? 503 : 200 });
    }
    const emails = await emailReminders();
    console.log("Reminder emails", JSON.stringify(emails));
    const failed = emails.status === "error" || (emails.status === "done" && emails.failed > 0);
    return NextResponse.json({ ...result, emails }, { status: failed ? 500 : 200 });
  } catch (error) {
    console.error("Paper-trade log failed", error);
    return NextResponse.json({ error: "The paper-trade log could not be updated." }, { status: 500 });
  }
}
