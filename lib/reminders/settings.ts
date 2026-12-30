import type { Locale } from "@/lib/swing/copy";

export interface Recipient {
  address: string;
  locale: Locale;
}

export interface EmailSettings {
  smtpUrl: string;
  from: string;
  recipients: Recipient[];
}

const ADDRESS = /^[^\s@:,<>]+@[^\s@:,<>]+\.[^\s@:,<>]+$/;

function parseRecipient(entry: string): Recipient {
  const [address, locale = "en", ...rest] = entry.split(":").map((part) => part.trim().toLowerCase());
  if (!ADDRESS.test(address) || (locale !== "en" && locale !== "es") || rest.length > 0) {
    // Leaves the value out: this message ends up in logs.
    throw new Error("EMAIL_TO must look like: me@example.com:en, dad@example.com:es");
  }
  return { address, locale };
}

/** Null when emails are not set up. Throws when they are set up wrongly, so the mistake is not silent. */
export function readEmailSettings(env: Record<string, string | undefined> = process.env): EmailSettings | null {
  const { SMTP_URL: smtpUrl, EMAIL_TO: to, EMAIL_FROM } = env;
  if (!smtpUrl && !to) {
    return null;
  }
  if (!smtpUrl || !to) {
    throw new Error("Emails need both SMTP_URL and EMAIL_TO.");
  }
  // Encrypted connections only: the address holds a password.
  if (!URL.canParse(smtpUrl) || new URL(smtpUrl).protocol !== "smtps:") {
    throw new Error("SMTP_URL must look like: smtps://user:password@smtp.example.com");
  }
  // Mail accounts such as Gmail log in with the address they send from.
  const from = EMAIL_FROM || decodeURIComponent(new URL(smtpUrl).username);
  if (!from.includes("@")) {
    throw new Error("EMAIL_FROM is needed because the SMTP_URL user is not an email address.");
  }
  const recipients = to.split(",").filter((entry) => entry.trim()).map(parseRecipient);
  return { smtpUrl, from, recipients: [...new Map(recipients.map((person) => [person.address, person])).values()] };
}
