// npm run content:check  [folder]
// npm run content:publish [folder]
import { loadContent } from "../lib/content/format.ts";
import { daysScheduled, publish } from "../lib/content/publish.ts";
import { connect } from "../lib/db/connect.ts";
import { arlingtonDate } from "../lib/game/day.ts";
import { databaseUrl } from "./database-url.ts";

const [command, folder = "content/days"] = process.argv.slice(2);
if (command !== "check" && command !== "publish") {
  console.error("Usage: node scripts/content.ts check|publish [folder]");
  process.exit(1);
}

const report = await loadContent(folder).catch((e) => {
  console.error(`Could not read ${folder}: ${e.message}`);
  process.exit(1);
});
for (const w of report.warnings) console.log(`warning  ${w}`);
for (const e of report.errors) console.log(`error    ${e}`);
console.log(`${report.days.length} valid day(s), ${report.errors.length} error(s) in ${folder}`);
// Publish nothing unless every file passes.
if (report.errors.length) process.exit(1);

if (command === "publish") {
  const sql = connect(databaseUrl());
  try {
    const today = arlingtonDate(Date.now());
    for (const o of await publish(sql, report.days, today)) {
      console.log(`${o.status.padEnd(10)} ${o.date}${o.reason ? `: ${o.reason}` : ""}`);
      if (o.status === "refused") process.exitCode = 1;
    }
    console.log(`Days scheduled in a row from today (${today}): ${await daysScheduled(sql, today)}`);
  } finally {
    await sql.end();
  }
}
