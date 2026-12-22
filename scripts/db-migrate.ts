// npm run db:migrate
import { connect } from "../lib/db/connect.ts";
import { migrate } from "../lib/db/migrate.ts";
import { databaseUrl } from "./database-url.ts";

const sql = connect(databaseUrl());
try {
  const applied = await migrate(sql, "db/migrations");
  console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Already up to date.");
} finally {
  await sql.end();
}
