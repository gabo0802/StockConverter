/* Sends everyone in EMAIL_TO a sample with made-up trades, to check the mail settings: npm run test-email */
import { getNewYorkDateKey } from "@/lib/indicators";
import { writeEmail } from "@/lib/reminders/email";
import { loadNews, openMailer, siteUrl } from "@/lib/reminders/job";
import { sampleEvents } from "@/lib/reminders/sample";
import { readEmailSettings } from "@/lib/reminders/settings";

async function main() {
  const settings = readEmailSettings();
  if (!settings) {
    throw new Error("Set SMTP_URL and EMAIL_TO first. The steps are in the readme.");
  }
  const now = Date.now();
  const events = sampleEvents(getNewYorkDateKey(new Date(now).toISOString()));
  const news = await loadNews(events.map((event) => event.trade.symbol), now);
  const mailer = openMailer(settings);
  for (const { address, locale } of settings.recipients) {
    const email = writeEmail(events, news, locale, siteUrl());
    const label = locale === "es" ? "PRUEBA con operaciones inventadas" : "TEST with made-up trades";
    await mailer.sendMail({ from: settings.from, to: address, ...email, subject: `${label}: ${email.subject}` });
    console.log(`Sent to ${address}`);
  }
  mailer.close();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
