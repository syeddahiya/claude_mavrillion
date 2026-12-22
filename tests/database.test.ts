/**
 * Runs against a real Postgres. Set TEST_DATABASE_URL to any server where you may create
 * databases; a temporary one is created and dropped. Skipped when the variable is unset.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { daysScheduled, publish } from "@/lib/content/publish";
import { type Sql, connect } from "@/lib/db/connect";
import { migrate } from "@/lib/db/migrate";
import { day } from "./fixtures/day";

const url = process.env.TEST_DATABASE_URL;
const TODAY = "2027-01-04";

describe.skipIf(!url)("database", () => {
  const name = `mav_test_${process.pid}_${Date.now()}`;
  let admin: Sql;
  let sql: Sql;

  beforeAll(async () => {
    admin = connect(url!);
    await admin.unsafe(`create database ${name}`);
    const target = new URL(url!);
    target.pathname = `/${name}`;
    sql = connect(target.href);
    await migrate(sql, "db/migrations");
  });
  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`drop database if exists ${name}`);
    await admin?.end();
  });

  const statuses = async (...days: ReturnType<typeof day>[]) =>
    (await publish(sql, days, TODAY)).map((o) => o.status);
  const versions = async (question: string) =>
    (await sql`select version from questions where id = ${question} order by version`).map((r) => r.version);

  it("applies migrations once and locks every table with row level security", async () => {
    expect(await migrate(sql, "db/migrations")).toEqual([]);
    const open = await sql`select relname from pg_class
      where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`;
    expect(open).toEqual([]);
  });

  it("publishes approved days only, and publishing again changes nothing", async () => {
    const draft = day("2027-01-06");
    draft.questions[3].approvedOn = null;
    expect(await statuses(day("2027-01-04"), day("2027-01-05"), draft)).toEqual(["published", "published", "draft"]);
    expect(await statuses(day("2027-01-04"), day("2027-01-05"))).toEqual(["unchanged", "unchanged"]);
    expect(await versions("question-0")).toEqual([1]);
    const [a] = await sql`select points from answers where question_id = 'question-0' and id = 'a4'`;
    expect(a.points).toBe(100);
    expect(await daysScheduled(sql, TODAY)).toBe(2);
  });

  it("makes a new version for a changed future day and keeps the old one", async () => {
    const changed = day("2027-01-05");
    changed.questions[0].prompt = "Reworded";
    expect(await statuses(changed)).toEqual(["updated"]);
    expect(await versions("question-0")).toEqual([1, 2]);
    // Going back reuses version 1 and does not create a third.
    expect(await statuses(day("2027-01-05"))).toEqual(["updated"]);
    expect(await versions("question-0")).toEqual([1, 2]);
  });

  it("refuses to change a day that has started, or to add a day in the past", async () => {
    const changed = day("2027-01-04");
    changed.questions[0].answers[0].tier = "rare";
    expect(await statuses(changed, day("2027-01-03"))).toEqual(["refused", "refused"]);
    const [a] = await sql`select tier from answers
      where question_id = 'question-0' and question_version = 1 and id = 'a0'`;
    expect(a.tier).toBe("common");
  });

  it("allows one run per browser per day and one result per round", async () => {
    const insert = () => sql`insert into guest_runs (guest_hash, challenge_date)
      values ('h', ${TODAY}) returning id`;
    const [run] = await insert();
    await expect(insert()).rejects.toThrow(/unique/);
    const end = () => sql`insert into round_results (run_id, round, outcome, points)
      values (${run.id}, 0, 'skip', 0)`;
    await end();
    await expect(end()).rejects.toThrow(/duplicate key/);
  });
});
