/* Applies each file in db/migrations once, in name order: npm run migrate */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { getSql } from "@/lib/db";

const directory = path.join(import.meta.dirname, "../db/migrations");

async function main() {
  const sql = getSql();
  await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  const applied = new Set((await sql<{ name: string }[]>`select name from schema_migrations`).map((row) => row.name));
  const pending = readdirSync(directory).filter((file) => file.endsWith(".sql") && !applied.has(file));
  for (const name of pending.sort()) {
    await sql.begin(async (transaction) => {
      await transaction.unsafe(readFileSync(path.join(directory, name), "utf8"));
      await transaction`insert into schema_migrations (name) values (${name})`;
    });
    console.log(`Applied ${name}`);
  }
  await sql.end();
}

void main();
