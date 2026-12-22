import { describe, expect, it } from "vitest";
import { MIN_ANSWERS, checkDay, loadContent } from "@/lib/content/format";
import { arlingtonDate, isDate, nextDate } from "@/lib/game/day";
import { day } from "./fixtures/day";

const problems = (change: (d: ReturnType<typeof day>) => void) => {
  const d = day("2027-01-04");
  change(d);
  return checkDay(d.date, { questions: d.questions }).join("\n");
};

describe("question file checks", () => {
  it("passes a complete day and the committed example", async () => {
    expect(problems(() => {})).toBe("");
    const example = await loadContent("content/example");
    expect(example.errors).toEqual([]);
    expect(example.days).toHaveLength(1);
  });
  it("needs seven questions", () => {
    expect(problems((d) => d.questions.pop())).toMatch(/exactly 7 questions, has 6/);
  });
  it("needs enough answers and a 100-point one", () => {
    expect(problems((d) => d.questions[0].answers.splice(MIN_ANSWERS - 1))).toMatch(/at least 5 answers/);
    expect(problems((d) => d.questions[0].answers.forEach((a) => (a.tier = "common")))).toMatch(/mavrillion/);
  });
  it("rejects two answers that share a spelling once normalized", () => {
    expect(problems((d) => d.questions[0].answers[1].aliases.push("The  ALPHA!"))).toMatch(/also a spelling of "a0"/);
  });
  it("needs a source before a question counts as approved", () => {
    expect(problems((d) => (d.questions[0].source = ""))).toMatch(/needs a source/);
    expect(problems((d) => Object.assign(d.questions[0], { source: "", approvedOn: null }))).toBe("");
  });
  it("reports malformed input instead of throwing", () => {
    expect(checkDay("2027-02-30", null)).toHaveLength(2);
    expect(checkDay("2027-01-04", { questions: [null, 1, {}, [], "x", { answers: [null] }, {}] }).length).toBeGreaterThan(7);
  });
});

describe("Arlington dates", () => {
  it("changes day at local midnight in both standard and daylight time", () => {
    expect(arlingtonDate(Date.parse("2027-01-04T05:59:59Z"))).toBe("2027-01-03");
    expect(arlingtonDate(Date.parse("2027-01-04T06:00:00Z"))).toBe("2027-01-04");
    expect(arlingtonDate(Date.parse("2027-07-04T04:59:59Z"))).toBe("2027-07-03");
    expect(arlingtonDate(Date.parse("2027-07-04T05:00:00Z"))).toBe("2027-07-04");
  });
  it("steps over month, year and daylight-saving boundaries", () => {
    expect(nextDate("2026-12-31")).toBe("2027-01-01");
    expect(nextDate("2027-03-13")).toBe("2027-03-14");
    expect(isDate("2027-02-29")).toBe(false);
    expect(isDate("2028-02-29")).toBe(true);
  });
});
