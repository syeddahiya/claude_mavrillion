// Milestone 3B evidence capture: node scripts/evidence.mjs [baseUrl]
// Needs a production build made with NEXT_PUBLIC_MAV_DEV_TOOLS=1 (for the ?dev preview panel)
// and Playwright's Chromium. Writes screenshots to docs/screens/3b/ and measurements to
// docs/evidence/3b-evidence.json. Rendering here is headless software WebGL (SwiftShader),
// so frame times are a pessimistic CPU-only measurement, not a real device result.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.argv[2] ?? "http://localhost:3100";
const OUT = "docs/screens/3b"; // state screenshots are JPEG; `_`-prefixed contrast inputs stay PNG (git-ignored)
const FILM = "docs/screens/3b/film";
mkdirSync(FILM, { recursive: true });
mkdirSync("docs/evidence", { recursive: true });
const evidence = { capturedAt: new Date().toISOString(), base, renderer: "headless Chromium, SwiftShader software WebGL", states: {} };

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });

async function open(opts, path = "/") {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base + path);
  await page.waitForSelector("canvas");
  await page.waitForFunction(() => document.getElementById("scene-host")?.dataset.carScreen, null, { timeout: 60_000 });
  await page.waitForTimeout(2500);
  return { page, ctx, errors };
}

/** Text elements to check, the car box, and whether any UI box covers the car. */
async function measure(page, name) {
  const data = await page.evaluate(() => {
    const vis = (el) => {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      let hiddenByAncestor = false;
      for (let a = el; a; a = a.parentElement) if (getComputedStyle(a).opacity === "0") hiddenByAncestor = true;
      return r.width > 0 && r.height > 0 && st.visibility !== "hidden" && !hiddenByAncestor;
    };
    const texts = [...document.querySelectorAll("main h1, main h2, main p, main span, main summary, main li")]
      .filter((el) => vis(el) && el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
      .filter((el) => !el.closest("[aria-label='Development preview']") && !el.closest("button"))
      .map((el) => {
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return { text: el.textContent.trim().slice(0, 40), x: r.x, y: r.y, w: r.width, h: r.height, size: parseFloat(st.fontSize), weight: +st.fontWeight, color: st.color };
      });
    const ui = [...document.querySelectorAll("main section, main [role=meter], main form")].filter(vis).map((el) => {
      const r = el.querySelector("form, h2, h1, p")?.getBoundingClientRect() ?? el.getBoundingClientRect();
      return { label: el.getAttribute("aria-label") || el.tagName, x: r.x, y: r.y, w: r.width, h: r.height };
    });
    const [cx, cy, cw, ch] = document.getElementById("scene-host").dataset.carScreen.split(",").map(Number);
    return { texts, ui, car: { x: cx, y: cy, w: cw, h: ch }, vw: innerWidth, vh: innerHeight };
  });
  const c = data.car;
  const inside = c.x >= -c.w * 0.1 && c.y >= 0 && c.x + c.w <= data.vw + c.w * 0.1 && c.y + c.h <= data.vh;
  let covered = 0;
  for (const u of data.ui) {
    const ox = Math.max(0, Math.min(c.x + c.w, u.x + u.w) - Math.max(c.x, u.x));
    const oy = Math.max(0, Math.min(c.y + c.h, u.y + u.h) - Math.max(c.y, u.y));
    covered = Math.max(covered, (ox * oy) / (c.w * c.h));
  }
  evidence.states[name] = { car: c, carInView: inside, carCoveredByUiFraction: +covered.toFixed(3), texts: data.texts };
  return data;
}

/**
 * Screenshots with the glyphs hidden, so text-background contrast can be computed from pixels.
 * `_bg-` keeps the text halo (WCAG treats a wide halo as the background); `_raw-` removes it too.
 */
async function textless(page, path) {
  const el = await page.addStyleTag({ content: "main *{color:transparent!important;caret-color:transparent!important} main svg{visibility:hidden!important} .mav-gold{background:none!important}" });
  await page.screenshot({ path, scale: "css" });
  await page.addStyleTag({ content: "main *{text-shadow:none!important} .mav-gold{filter:none!important}" });
  await page.screenshot({ path: path.replace("/_bg-", "/_raw-"), scale: "css" });
  void el;
}

// ---------- A/B: opening screens ----------
{
  const { page, ctx, errors } = await open({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  await page.screenshot({ path: `${OUT}/desktop-opening.jpg` });
  await measure(page, "desktop-opening");
  await page.screenshot({ path: `${OUT}/_c-desktop-opening.png`, scale: "css" });
  await textless(page, `${OUT}/_bg-desktop-opening.png`);
  evidence.states["desktop-opening"].errors = errors;
  await ctx.close();
}
{
  const { page, ctx, errors } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.screenshot({ path: `${OUT}/mobile-opening.jpg` });
  await measure(page, "mobile-opening");
  await page.screenshot({ path: `${OUT}/_c-mobile-opening.png`, scale: "css" });
  await textless(page, `${OUT}/_bg-mobile-opening.png`);
  evidence.states["mobile-opening"].errors = errors;
  await ctx.close();
}

// ---------- C: a real round on desktop: question, wrong, rare reveal, filmstrip + sync log ----------
{
  const { page, ctx, errors } = await open({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  await page.getByRole("button", { name: /^play$/i }).click();
  const input = page.getByLabel("Your answer");
  await input.waitFor();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/desktop-question.jpg` });
  await measure(page, "desktop-question");
  await page.screenshot({ path: `${OUT}/_c-desktop-question.png`, scale: "css" });
  await input.fill("Zzzz");
  await input.press("Enter");
  await page.getByText("Not recognized").waitFor();
  await page.screenshot({ path: `${OUT}/desktop-wrong-answer.jpg` });
  // Rare answer (70 points): filmstrip from submit until the next question is playable.
  await input.fill("Preston Hall");
  // In-page per-frame logger: compares the scene's travelled metres with the on-screen journey readout.
  await page.evaluate(() => {
    const log = (window.__syncLog = []);
    const host = document.getElementById("scene-host");
    const tick = () => {
      const readout = document.querySelector("[role=meter] span")?.textContent ?? "";
      const shown = parseInt(readout.replace(/[^0-9]/g, ""), 10);
      log.push({ t: performance.now(), scene: +host.dataset.metres, shown });
      if (log.length < 2000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const t0 = Date.now();
  await input.press("Enter");
  const frames = [];
  const sync = [];
  let n = 0;
  while (Date.now() - t0 < 9000) {
    const ts = Date.now() - t0;
    const s = await page.evaluate(() => {
      const host = document.getElementById("scene-host").dataset;
      const readout = document.querySelector("[role=meter] span")?.textContent;
      const q = document.querySelector("input[aria-label='Your answer']");
      return { carX: +host.carX, metres: +host.metres, readout, question: !!q && !q.readOnly && !document.querySelector("[aria-label='Answer result']") };
    });
    sync.push({ ms: ts, ...s });
    if (n % 3 === 0) {
      const f = `${FILM}/rare-${String(frames.length).padStart(2, "0")}.jpg`;
      await page.screenshot({ path: f, type: "jpeg", quality: 70, scale: "css" });
      frames.push({ ms: ts, file: f });
    }
    if (n === 3) await page.screenshot({ path: `${OUT}/desktop-reveal-rare.jpg` });
    if (s.question && ts > 1500) break;
    n++;
    await page.waitForTimeout(90);
  }
  const frameLog = await page.evaluate(() => window.__syncLog);
  const moving = frameLog.filter((f, i) => i > 0 && f.scene !== frameLog[i - 1].scene);
  const mismatches = frameLog.filter((f) => Math.abs(Math.round(f.scene) - f.shown) > 1);
  evidence.rareRound = {
    frames,
    sync,
    perFrameSync: { frames: frameLog.length, framesWhileMoving: moving.length, mismatchesOver1m: mismatches.length, first: frameLog[0], last: frameLog.at(-1) },
  };
  await measure(page, "desktop-round2-question");
  evidence.states["desktop-round"] = { errors };
  await ctx.close();
}

// ---------- D: mobile question, and with the on-screen keyboard (simulated by a 508 px tall viewport) ----------
for (const [name, w, h] of [["desktop-question", 1280, 720], ["mobile-question", 390, 844], ["mobile-question-keyboard", 390, 508]]) {
  const mobile = w < 600;
  const { page, ctx } = await open({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile });
  await page.getByRole("button", { name: /^play$/i }).click();
  await page.getByLabel("Your answer").waitFor();
  await page.getByLabel("Your answer").fill("Texas");
  await page.waitForTimeout(600);
  if (mobile) await page.screenshot({ path: `${OUT}/${name}.jpg` });
  await measure(page, name);
  await page.screenshot({ path: `${OUT}/_c-${name}.png`, scale: "css" });
  await textless(page, `${OUT}/_bg-${name}.png`);
  await ctx.close();
}

// ---------- E: development preview: 10 vs 100 points, mascot, parking, performance ----------
{
  const { page, ctx, errors } = await open({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }, "/?dev");
  const label = () => page.getByTestId("dev-label").textContent();
  const drive = async (btn, shotAt) => {
    const before = +(await page.evaluate(() => document.getElementById("scene-host").dataset.carX));
    await page.getByRole("button", { name: btn }).click();
    if (shotAt) {
      for (const [ms, file] of shotAt) {
        await page.waitForTimeout(ms);
        await page.screenshot({ path: file });
      }
    }
    await page.waitForFunction(() => /last drive/.test(document.querySelector("[data-testid=dev-label]").textContent), null, { timeout: 30_000 });
    const after = +(await page.evaluate(() => document.getElementById("scene-host").dataset.carX));
    const text = await label();
    await page.getByRole("button", { name: "Reset" }).click();
    await page.waitForTimeout(1200);
    return { button: btn, worldUnits: +(after - before).toFixed(1), label: text };
  };
  const ten = await drive("+10 Common");
  const hundred = await drive("+100 Mavrillion", [
    [1350, `${OUT}/desktop-mavrillion-celebration.jpg`],
    [1500, `${OUT}/desktop-mavrillion-drive.jpg`],
  ]);
  evidence.tenVsHundred = { ten, hundred };
  await page.getByRole("button", { name: "Park at 700" }).click();
  await page.waitForTimeout(5200);
  await page.screenshot({ path: `${OUT}/desktop-parking-turn.jpg` });
  await page.waitForFunction(() => /parked/.test(document.querySelector("[data-testid=dev-label]").textContent), null, { timeout: 60_000 });
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Close" }).click();
  // The preview runs outside a game, so hide the idle title card for an unobstructed view.
  await page.addStyleTag({ content: "section[aria-label=Welcome]{display:none!important}" });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/desktop-parking-premium.jpg` });
  evidence.premiumParking = { label: await page.evaluate(() => document.getElementById("scene-host").dataset.parkedSlot) };
  // Frame times while idle-animating and while driving, high and low quality.
  const perf = {};
  for (const q of ["high", "low"]) {
    await page.evaluate((q) => document.getElementById("scene-host").__setQuality(q), q);
    await page.evaluate(() => document.getElementById("scene-host").__scene.reset());
    await page.waitForTimeout(4500);
    perf[q] = await page.evaluate(() => document.getElementById("scene-host").__scene.stats());
  }
  evidence.performance = perf;
  evidence.devErrors = errors;
  await ctx.close();
}

// ---------- E2: performance at DPR 1 while idle and during a 100-point drive ----------
{
  const { page, ctx } = await open({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, "/?dev");
  const out = {};
  for (const q of ["high", "low"]) {
    await page.evaluate((q) => document.getElementById("scene-host").__setQuality(q), q);
    await page.waitForTimeout(3000);
    const idle = await page.evaluate(() => document.getElementById("scene-host").__scene.stats());
    await page.getByRole("button", { name: "+100 Mavrillion" }).click();
    await page.waitForTimeout(3000);
    const driving = await page.evaluate(() => document.getElementById("scene-host").__scene.stats());
    await page.waitForFunction(() => /last drive/.test(document.querySelector("[data-testid=dev-label]").textContent), null, { timeout: 30_000 });
    await page.getByRole("button", { name: "Reset" }).click();
    await page.waitForTimeout(1000);
    out[q] = { idle, driving };
  }
  evidence.performanceDpr1 = out;
  await ctx.close();
}

// ---------- F: full desktop game to the results over the parked car ----------
{
  const { page, ctx, errors } = await open({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  await page.getByRole("button", { name: /^play$/i }).click();
  const input = page.getByLabel("Your answer");
  const answers = ["Pickard Hall", "Cooper Street", "arlington state colege", "College of Engineering", "Golf", "Arbor Oaks", "Lot 55"];
  for (let i = 0; i < 7; i++) {
    await input.waitFor({ timeout: 30_000 });
    await input.fill(answers[i]);
    await input.press("Enter");
    await page.getByRole("region", { name: "Answer result" }).waitFor();
    if (i === 4) await page.screenshot({ path: `${OUT}/desktop-reveal-mavrillion-live.jpg` });
    await page.getByRole("region", { name: "Answer result" }).waitFor({ state: "detached", timeout: 20_000 });
  }
  await page.waitForTimeout(3600);
  await page.screenshot({ path: `${OUT}/desktop-final-parking.jpg` });
  await page.getByRole("region", { name: "Results" }).waitFor({ timeout: 30_000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/desktop-results.jpg` });
  await measure(page, "desktop-results");
  await page.screenshot({ path: `${OUT}/_c-desktop-results.png`, scale: "css" });
  await textless(page, `${OUT}/_bg-desktop-results.png`);
  evidence.states["desktop-results"].errors = errors;
  evidence.finalRun = await page.evaluate(() => ({ ...document.getElementById("scene-host").dataset }));
  await ctx.close();
}

await browser.close();
writeFileSync("docs/evidence/3b-evidence.json", JSON.stringify(evidence, null, 2));
console.log("ok", Object.keys(evidence.states));
