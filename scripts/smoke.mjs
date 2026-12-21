// Browser smoke test: node scripts/smoke.mjs [baseUrl]
// Plays all seven rounds at desktop and mobile sizes; checks the canvas stays mounted
// (same element, exactly one) and there are no console errors.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.argv[2] ?? "http://localhost:3100";
const answers = ["Texas Hall", "Cooper Street", "arlington state colege", "College of Engineering", "Golf", "Arbor Oaks", "Lot 55"];
// round 1 first tries a wrong answer; round 3 (desktop only) times out for real.
const sizes = [
  { name: "desktop", width: 1280, height: 720, timeout: true },
  { name: "mobile", width: 390, height: 844, mobile: true, timeout: false },
];

let failed = false;
for (const size of sizes) {
  const browser = await chromium.launch();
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
  await page.goto(base);
  await page.waitForSelector("canvas");
  await page.evaluate(() => (document.querySelector("canvas").dataset.marker = "same"));
  const canvasOk = async () =>
    page.evaluate(() => document.querySelectorAll("canvas").length === 1 && document.querySelector("canvas").dataset.marker === "same");
  const shot = (n) => page.screenshot({ path: `docs/screens/${size.name}-${n}.png` });

  await shot("1-intro");
  await page.getByRole("button", { name: /start development challenge/i }).click();
  const input = page.getByLabel("Your answer");
  const log = [];
  for (let round = 0; round < 7; round++) {
    await input.waitFor();
    if (round === 0) {
      await input.fill("Zzzz"); // wrong
      await input.press("Enter");
      await page.getByText("Not recognized").waitFor();
      await shot("2-wrong");
    }
    if (round === 2 && size.timeout) {
      await page.getByText("Time's up").first().waitFor({ timeout: 32_000 });
    } else {
      await input.fill(answers[round]);
      await input.press("Enter");
    }
    const next = page.getByRole("button", { name: /next question|park the car/i });
    await next.waitFor();
    await page.waitForFunction(() => !document.body.innerText.includes("Driving"), null, { timeout: 15_000 });
    if (round === 1) await shot("3-reveal");
    log.push(await page.locator('[aria-label="Answer result"]').innerText());
    await next.click();
  }
  await page.getByRole("region", { name: "Results" }).waitFor({ timeout: 15_000 });
  await page.getByText("Accepted answers").first().waitFor({ timeout: 5_000 });
  await shot("4-results");
  const text = await page.getByRole("region", { name: "Results" }).innerText();
  const parked = await page.evaluate(() => document.getElementById("scene-host").dataset.parkedSlot);
  console.log(`\n== ${size.name} ==`);
  console.log(log.map((l) => l.replace(/\n/g, " | ")).join("\n"));
  console.log(text.split("\n").slice(0, 4).join(" / "), "| parked slot:", parked);
  const ok = (await canvasOk()) && errors.length === 0 && parked !== undefined;
  console.log("canvas persisted:", await canvasOk(), "| console errors:", errors.length, errors);
  if (!ok) failed = true;
  await browser.close();
}
process.exit(failed ? 1 : 0);
