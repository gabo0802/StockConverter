import postgres from "postgres";

let client: postgres.Sql | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

/** Opens on first use, so the site still runs without a database. */
export function getSql(): postgres.Sql {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set.");
  }
  // Pooled free-tier databases do not support prepared statements.
  client ??= postgres(url, { max: 1, prepare: false });
  return client;
}
