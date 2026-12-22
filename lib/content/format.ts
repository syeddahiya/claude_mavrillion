/**
 * The question file: one JSON file per day, named YYYY-MM-DD.json. This module reads and
 * checks those files; it touches no database, so `content:check` works offline.
 */
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { MAX_ANSWER_LENGTH, ROUNDS, TIER_POINTS } from "../game/config.ts";
import { isDate } from "../game/day.ts";
import { normalize } from "../game/normalize.ts";
import type { Category, Tier } from "../game/types.ts";

/** A question needs at least this many accepted answers to be broad enough (spec section 5). */
export const MIN_ANSWERS = 5;

const CATEGORIES: Record<Category, true> = {
  "Campus buildings": true,
  Geography: true,
  History: true,
  Academics: true,
  "Student life": true,
  Parking: true,
};

export interface ContentAnswer {
  id: string;
  label: string;
  tier: Tier;
  aliases: string[];
}

export interface ContentQuestion {
  id: string;
  category: Category;
  prompt: string;
  /** Where the answers were verified. */
  source: string;
  /** Date you reviewed and approved the question, or null while it is a draft. */
  approvedOn: string | null;
  answers: ContentAnswer[];
}

export interface Day {
  date: string;
  questions: ContentQuestion[];
}

export interface Report {
  days: Day[];
  errors: string[];
  warnings: string[];
}

export const isApproved = (day: Day) => day.questions.every((q) => q.approvedOn !== null);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v);

/** Check one parsed file. Returns the problems found; an empty list means it is a valid Day. */
export function checkDay(date: string, data: unknown): string[] {
  const errors: string[] = [];
  const err = (where: string, message: string) => errors.push(`${date}${where}: ${message}`);

  if (!isDate(date)) err("", "the file name must be a real date, YYYY-MM-DD.json");
  if (!isRecord(data) || !Array.isArray(data.questions)) {
    err("", 'the file must look like { "questions": [ ... ] }');
    return errors;
  }
  if (data.questions.length !== ROUNDS) {
    err("", `needs exactly ${ROUNDS} questions, has ${data.questions.length}`);
  }

  const questionIds = new Set<string>();
  data.questions.forEach((q: unknown, i: number) => {
    const at = ` question ${i + 1}`;
    if (!isRecord(q)) return err(at, "is not an object");
    if (!isId(q.id)) err(at, "id must be lowercase words joined by hyphens");
    else if (questionIds.has(q.id)) err(at, `id "${q.id}" is used twice on this day`);
    else questionIds.add(q.id);
    if (!isText(q.prompt)) err(at, "prompt is empty");
    if (typeof q.category !== "string" || !Object.hasOwn(CATEGORIES, q.category)) {
      err(at, `category must be one of: ${Object.keys(CATEGORIES).join(", ")}`);
    }
    if (q.approvedOn !== null && !(typeof q.approvedOn === "string" && isDate(q.approvedOn))) {
      err(at, "approvedOn must be a date (YYYY-MM-DD) or null");
    }
    if (typeof q.source !== "string") err(at, "source must be text");
    else if (q.approvedOn !== null && !isText(q.source)) err(at, "an approved question needs a source");
    if (!Array.isArray(q.answers)) return err(at, "answers must be a list");
    if (q.answers.length < MIN_ANSWERS) {
      err(at, `needs at least ${MIN_ANSWERS} answers, has ${q.answers.length}`);
    }

    const answerIds = new Set<string>();
    const spellings = new Map<string, string>(); // normalized spelling -> answer id
    let hasTop = false;
    q.answers.forEach((a: unknown, j: number) => {
      const here = `${at} answer ${j + 1}`;
      if (!isRecord(a)) return err(here, "is not an object");
      const id = isId(a.id) ? a.id : null;
      if (!id) err(here, "id must be lowercase words joined by hyphens");
      else if (answerIds.has(id)) err(here, `id "${id}" is used twice`);
      else answerIds.add(id);
      if (typeof a.tier !== "string" || !Object.hasOwn(TIER_POINTS, a.tier)) {
        err(here, `tier must be one of: ${Object.keys(TIER_POINTS).join(", ")}`);
      } else if (a.tier === "mavrillion") hasTop = true;
      if (!isText(a.label)) return err(here, "label is empty");
      if (!Array.isArray(a.aliases) || !a.aliases.every(isText)) {
        return err(here, "aliases must be a list of text (it can be empty)");
      }
      for (const spelling of [a.label, ...(a.aliases as string[])]) {
        const form = normalize(spelling);
        if (!form) err(here, `"${spelling}" has no letters or digits to match`);
        else if (spelling.length > MAX_ANSWER_LENGTH) {
          err(here, `"${spelling}" is longer than a player can type`);
        } else if (spellings.has(form) && spellings.get(form) !== (id ?? here)) {
          err(here, `"${spelling}" is also a spelling of "${spellings.get(form)}"`);
        } else spellings.set(form, id ?? here);
      }
    });
    if (!hasTop) err(at, "needs at least one mavrillion (100 point) answer");
  });
  return errors;
}

/** Read and check every .json file in a folder. Only valid days are returned in `days`. */
export async function loadContent(dir: string): Promise<Report> {
  const report: Report = { days: [], errors: [], warnings: [] };
  const files = (await readdir(dir)).filter((f) => f.endsWith(".json")).sort();
  const firstUse = new Map<string, string>(); // question id -> date

  for (const file of files) {
    const date = file.slice(0, -".json".length);
    let data: unknown;
    try {
      data = JSON.parse(await readFile(path.join(dir, file), "utf8"));
    } catch (e) {
      report.errors.push(`${file}: not valid JSON (${(e as Error).message})`);
      continue;
    }
    const errors = checkDay(date, data);
    if (errors.length) {
      report.errors.push(...errors);
      continue;
    }
    const day: Day = { date, questions: (data as Omit<Day, "date">).questions };
    for (const q of day.questions) {
      const earlier = firstUse.get(q.id);
      if (earlier) report.warnings.push(`${date}: question "${q.id}" was already used on ${earlier}`);
      else firstUse.set(q.id, date);
    }
    if (!isApproved(day)) report.warnings.push(`${date}: still a draft, it will not be published`);
    report.days.push(day);
  }
  return report;
}
