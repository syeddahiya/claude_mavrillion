/** A temporary database on TEST_DATABASE_URL, migrated, and dropped afterwards. */
import { type Sql, connect } from "@/lib/db/connect";
import { migrate } from "@/lib/db/migrate";

export const url = process.env.TEST_DATABASE_URL;
let count = 0;

export async function temporaryDatabase(): Promise<{ sql: Sql; drop: () => Promise<void> }> {
  const name = `mav_test_${process.pid}_${Date.now()}_${count++}`;
  const admin = connect(url!);
  await admin.unsafe(`create database ${name}`);
  const target = new URL(url!);
  target.pathname = `/${name}`;
  const sql = connect(target.href);
  await migrate(sql, "db/migrations");
  return {
    sql,
    drop: async () => {
      await sql.end();
      await admin.unsafe(`drop database if exists ${name}`);
      await admin.end();
    },
  };
}
