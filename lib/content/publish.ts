/** Write approved days into the database. See docs/CONTENT.md for the rules. */
import type postgres from "postgres";
import type { Sql } from "../db/connect.ts";
import { pointsForTier } from "../game/config.ts";
import { nextDate } from "../game/day.ts";
import { type ContentQuestion, type Day, isApproved } from "./format.ts";

export type Status = "published" | "updated" | "unchanged" | "draft" | "refused";
export interface Outcome {
  date: string;
  status: Status;
  reason?: string;
}

type Tx = postgres.TransactionSql;

/** Everything a player can notice about a question. Points and approval date are left out. */
function fingerprint(q: Omit<ContentQuestion, "approvedOn">): string {
  return JSON.stringify([
    q.id,
    q.category,
    q.prompt,
    q.source,
    q.answers.map((a) => [a.id, a.label, a.tier, a.aliases]),
  ]);
}

async function storedQuestion(tx: Tx, id: string, version: number) {
  const [q] = await tx`select category, prompt, source from questions
    where id = ${id} and version = ${version}`;
  const answers = await tx`select id, label, tier, points, aliases from answers
    where question_id = ${id} and question_version = ${version} order by position`;
  return {
    id,
    category: q.category,
    prompt: q.prompt,
    source: q.source,
    answers: answers.map((a) => ({
      id: a.id,
      label: a.label,
      tier: a.tier,
      points: a.points as number,
      aliases: a.aliases as string[],
    })),
  };
}

/** Reuse the version with identical content and points, otherwise store the next one. */
async function saveQuestion(tx: Tx, q: ContentQuestion): Promise<number> {
  const versions = await tx`select version from questions where id = ${q.id} order by version`;
  for (const { version } of versions) {
    const old = await storedQuestion(tx, q.id, version);
    if (fingerprint(old) === fingerprint(q) && old.answers.every((a) => a.points === pointsForTier(a.tier))) {
      return version;
    }
  }
  const version = (versions.at(-1)?.version ?? 0) + 1;
  await tx`insert into questions (id, version, category, prompt, source, approved_on)
    values (${q.id}, ${version}, ${q.category}, ${q.prompt}, ${q.source}, ${q.approvedOn})`;
  for (const [position, a] of q.answers.entries()) {
    await tx`insert into answers
      (question_id, question_version, id, position, label, tier, points, aliases)
      values (${q.id}, ${version}, ${a.id}, ${position}, ${a.label}, ${a.tier},
              ${pointsForTier(a.tier)}, ${a.aliases})`;
  }
  return version;
}

async function publishDay(tx: Tx, day: Day, today: string): Promise<Outcome> {
  const { date } = day;
  const existing = await tx`select q.question_id, q.question_version
    from daily_challenges d join challenge_questions q using (challenge_date)
    where d.challenge_date = ${date} order by q.position`;
  const started = date <= today;

  if (existing.length) {
    const before: string[] = [];
    for (const row of existing) {
      before.push(fingerprint(await storedQuestion(tx, row.question_id, row.question_version)));
    }
    const same = before.join() === day.questions.map(fingerprint).join();
    if (started) {
      return same
        ? { date, status: "unchanged" }
        : { date, status: "refused", reason: "this day has started, so it can no longer change" };
    }
  } else if (date < today) {
    return { date, status: "refused", reason: "this date has passed" };
  }

  const versions: number[] = [];
  for (const q of day.questions) versions.push(await saveQuestion(tx, q));
  if (existing.length && existing.every((r, i) =>
    r.question_id === day.questions[i].id && r.question_version === versions[i])) {
    return { date, status: "unchanged" };
  }

  await tx`delete from daily_challenges where challenge_date = ${date}`;
  await tx`insert into daily_challenges (challenge_date) values (${date})`;
  for (const [position, q] of day.questions.entries()) {
    await tx`insert into challenge_questions (challenge_date, position, question_id, question_version)
      values (${date}, ${position}, ${q.id}, ${versions[position]})`;
  }
  return { date, status: existing.length ? "updated" : "published" };
}

/** `today` is the Arlington date. Each day is saved in its own transaction. */
export async function publish(sql: Sql, days: Day[], today: string): Promise<Outcome[]> {
  const outcomes: Outcome[] = [];
  for (const day of days) {
    if (!isApproved(day)) {
      outcomes.push({ date: day.date, status: "draft" });
      continue;
    }
    outcomes.push(
      await sql.begin(async (tx) => {
        await tx`select pg_advisory_xact_lock(hashtext('mavrillion:publish'))`;
        return publishDay(tx, day, today);
      }),
    );
  }
  return outcomes;
}

/** How many days in a row, starting today, have a challenge. */
export async function daysScheduled(sql: Sql, today: string): Promise<number> {
  const rows = await sql`select to_char(challenge_date, 'YYYY-MM-DD') as date
    from daily_challenges where challenge_date >= ${today} order by challenge_date`;
  let expected = today;
  let n = 0;
  for (const { date } of rows) {
    if (date !== expected) break;
    n++;
    expected = nextDate(expected);
  }
  return n;
}
