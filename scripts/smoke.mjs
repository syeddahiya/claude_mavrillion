// Browser smoke test: node scripts/smoke.mjs [baseUrl]
// The server needs a database with a challenge for today (npm run db:migrate && npm run db:demo).
// Plays all seven rounds at desktop and mobile sizes; checks the canvas stays mounted
// (same element, exactly one), rounds advance with no Next button, the car parks,
// results appear over the scene, and there are no console errors.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.argv[2] ?? "http://localhost:3100";
const answers = ["Texas Hall", "Cooper Street", "arlington state colege", "College of Engineering", "Golf", "Arbor Oaks", "Lot 55"];
// round 1 first tries a wrong answer; round 3 (desktop only) times out for real; round 5 is skipped on mobile.
const sizes = [
  { name: "desktop", width: 1280, height: 720, timeout: true },
  { name: "mobile", width: 390, height: 844, mobile: true, timeout: false },
];

let failed = false;
for (const size of sizes) {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
  const ctx = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    isMobile: !!size.mobile,
    hasTouch: !!size.mobile,
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  const resultsBodies = [];
  page.on("response", async (r) => {
    if (r.url().includes("/api/run/results")) resultsBodies.push(await r.text().catch(() => ""));
  });
  await page.goto(base);
  await page.waitForSelector("canvas");
  await page.evaluate(() => (document.querySelector("canvas").dataset.marker = "same"));
  const canvasOk = async () =>
    page.evaluate(() => document.querySelectorAll("canvas").length === 1 && document.querySelector("canvas").dataset.marker === "same");

  await page.getByRole("button", { name: /^play$/i }).click();
  const input = page.getByLabel("Your answer");
  const log = [];
  for (let round = 0; round < 7; round++) {
    await input.waitFor({ timeout: 30_000 });
    await page.getByRole("region", { name: "Question" }).filter({ hasText: `Round ${round + 1} of 7` }).waitFor();
    if (round === 1) {
      // A refresh mid-round resumes the same round.
      await page.reload();
      await page.getByRole("button", { name: /^resume$/i }).click();
      await page.getByRole("region", { name: "Question" }).filter({ hasText: "Round 2 of 7" }).waitFor();
      await page.evaluate(() => (document.querySelector("canvas").dataset.marker = "same"));
    }
    if (round === 0) {
      await input.fill("Zzzz");
      await input.press("Enter");
      await page.getByText("Not recognized").waitFor();
    }
    if (round === 2 && size.timeout) {
      await page.getByText("Time's up").first().waitFor({ timeout: 32_000 });
    } else if (round === 4 && size.mobile) {
      await page.getByRole("button", { name: /skip/i }).click();
    } else {
      await input.fill(answers[round]);
      await input.press("Enter");
    }
    const result = page.getByRole("region", { name: "Answer result" });
    await result.waitFor({ timeout: 10_000 });
    log.push((await result.innerText()).replace(/\n/g, " | "));
    // No Next button: the game advances by itself once the car stops.
    if (await page.getByRole("button", { name: /next question|park the car/i }).count()) throw new Error("Next button present");
    await result.waitFor({ state: "detached", timeout: 20_000 });
  }
  await page.getByRole("region", { name: "Results" }).waitFor({ timeout: 30_000 });
  await page.getByRole("button", { name: /your answers/i }).click();
  await page.locator("details summary").first().click();
  await page.locator("details p.italic").first().waitFor({ timeout: 10_000 }); // the round's prompt
  // Players must never receive or see the answer banks.
  if (await page.getByText(/Accepted answers/).count()) throw new Error("Answer bank shown to a player");
  if (resultsBodies.some((b) => b.includes('"accepted":['))) throw new Error("Answer bank sent to a player");
  const text = await page.getByRole("region", { name: "Results" }).innerText();
  const host = await page.evaluate(() => ({ ...document.getElementById("scene-host").dataset }));
  console.log(`\n== ${size.name} ==`);
  console.log(log.join("\n"));
  console.log(text.split("\n").slice(0, 4).join(" / "), "| parked slot:", host.parkedSlot, "| metres:", host.metres);
  const persisted = await canvasOk();
  // One run a day: after a refresh the finished result is shown, not a new game.
  const score = text.match(/(\d+)\s*\/ 700/)?.[1];
  await page.reload();
  await page.getByRole("button", { name: /view today's result/i }).click();
  await page.getByRole("region", { name: "Results" }).filter({ hasText: `${score}` }).waitFor({ timeout: 30_000 });
  console.log("result still there after refresh:", score);
  const ok = persisted && errors.length === 0 && host.parkedSlot !== undefined && score !== undefined;
  console.log("canvas persisted:", persisted, "| console errors:", errors.length, errors);
  if (!ok) failed = true;
  await browser.close();
}
process.exit(failed ? 1 : 0);
