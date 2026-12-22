import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import type { Sql } from "./connect.ts";

/** Apply every migration not yet recorded, all in one transaction. Returns the names applied. */
export async function migrate(sql: Sql, dir: string): Promise<string[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  return await sql.begin(async (tx) => {
    // Two migrate commands run at once must not apply the same file twice.
    await tx`select pg_advisory_xact_lock(hashtext('mavrillion:migrate'))`;
    await tx`create table if not exists schema_migrations (
      name text primary key, applied_at timestamptz not null default now())`;
    await tx`alter table schema_migrations enable row level security`;
    const done = new Set((await tx`select name from schema_migrations`).map((r) => r.name as string));
    const applied: string[] = [];
    for (const file of files) {
      if (done.has(file)) continue;
      await tx.unsafe(await readFile(path.join(dir, file), "utf8"));
      await tx`insert into schema_migrations (name) values (${file})`;
      applied.push(file);
    }
    return applied;
  });
}
