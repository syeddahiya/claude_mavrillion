// npm run db:demo -- [days]
// DEVELOPMENT DATABASES ONLY. Publishes the public sample questions for today and the
// following days, so the game can be tried before any real questions exist.
import { loadContent } from "../lib/content/format.ts";
import { publish } from "../lib/content/publish.ts";
import { connect } from "../lib/db/connect.ts";
import { arlingtonDate, nextDate } from "../lib/game/day.ts";
import { databaseUrl } from "./database-url.ts";

const count = Number(process.argv[2] ?? 7);
const [sample] = (await loadContent("content/example")).days;
const questions = sample.questions.map((q) => ({ ...q, source: "demo sample", approvedOn: "2026-12-22" }));

const sql = connect(databaseUrl());
try {
  const today = arlingtonDate(Date.now());
  const days = [];
  for (let date = today; days.length < count; date = nextDate(date)) days.push({ date, questions });
  // A day that already exists and has started is left as it is.
  for (const o of await publish(sql, days, today)) console.log(`${o.status.padEnd(10)} ${o.date}`);
} finally {
  await sql.end();
}
