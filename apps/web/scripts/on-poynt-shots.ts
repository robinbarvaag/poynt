/**
 * Skjermbilder av On Poynt-sider (desktop + mobil), innlogget via magic link
 * som leses fra dev-loggen. Brukes til visuell gjennomgang av medlemsområdet.
 *
 * Forutsetter at dev-serveren kjører med utskriften til en fil:
 *   bun run dev > dev.log 2>&1
 *
 *   SHOT_EMAIL=<medlem> bun apps/web/scripts/on-poynt-shots.ts <utmappe> <dev.log> navn=/on-poynt/sti …
 *
 * Valg via env: SHOT_VIEWPORTS=desktop,nettbrett,mobil (standard desktop,mobil).
 * I Git Bash: sett MSYS_NO_PATHCONV=1, ellers skrives /on-poynt/… om til en
 * Windows-sti. Nettleserprofilen (innloggingen) lagres ved siden av utmappa.
 * Puppeteer, ikke Playwright — Playwright henger under Bun på Windows.
 */
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import puppeteer from "puppeteer";

const [outDir, devLog, ...targets] = process.argv.slice(2);
if (!outDir || !devLog) throw new Error("mangler utmappe/devlogg");
const base = "http://localhost:3000";
const email = process.env.SHOT_EMAIL;
if (!email) throw new Error("sett SHOT_EMAIL til e-posten til et medlem");
const viewports = (process.env.SHOT_VIEWPORTS ?? "desktop,mobil").split(",");
await mkdir(outDir, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  headless: true,
  userDataDir: join(outDir, "..", "chrome-profil"),
  args: ["--window-size=1440,900"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
if (process.env.SHOT_THEME === "dark") {
  await page.emulateMediaFeatures([
    { name: "prefers-color-scheme", value: "dark" },
  ]);
}

const problems: string[] = [];
let current = "";
page.on("console", (msg) => {
  if (msg.type() === "error")
    problems.push(`[${current}] console: ${msg.text().slice(0, 300)}`);
});
page.on("pageerror", (err) =>
  problems.push(`[${current}] pageerror: ${String(err).slice(0, 300)}`)
);
page.on("response", (res) => {
  if (res.status() >= 400 && !res.url().includes("favicon"))
    problems.push(`[${current}] ${res.status()} ${res.url().slice(0, 160)}`);
});

async function login() {
  const before = (await readFile(devLog, "utf8")).length;
  const res = await fetch(`${base}/on-poynt/api/auth/sign-in/magic-link`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: base },
    body: JSON.stringify({ email, callbackURL: "/on-poynt/oversikt" }),
  });
  if (!res.ok) throw new Error(`magic link: ${res.status} ${await res.text()}`);
  let url: string | undefined;
  for (let i = 0; i < 30 && !url; i++) {
    await sleep(500);
    const log = (await readFile(devLog, "utf8")).slice(before);
    url = log.match(/https?:\/\/\S+magic-link\/verify\S+/)?.[0];
  }
  if (!url) throw new Error("fant ikke magic link i dev-loggen");
  await page.goto(url, { waitUntil: "networkidle2", timeout: 120_000 });
  console.log(`innlogget → ${page.url()}`);
}

current = "login-sjekk";
await page.goto(`${base}/on-poynt/oversikt`, {
  waitUntil: "networkidle2",
  timeout: 180_000,
});
if (page.url().includes("/innlogging")) await login();

const sizes: Record<string, { width: number; height: number }> = {
  desktop: { width: 1440, height: 900 },
  nettbrett: { width: 820, height: 1100 },
  mobil: { width: 390, height: 844 },
};

for (const target of targets) {
  const [name, path] = target.split("=");
  if (!name || !path) continue;
  current = name;
  for (const vp of viewports) {
    const size = sizes[vp];
    if (!size) continue;
    await page.setViewport({ ...size, isMobile: vp === "mobil" });
    try {
      await page.goto(`${base}${path}`, {
        waitUntil: "networkidle2",
        timeout: 180_000,
      });
    } catch (err) {
      problems.push(`[${name}] goto: ${String(err).slice(0, 200)}`);
    }
    await sleep(1200);
    // Lukk omvisninger (driver.js) så de ikke dekker skjermbildet.
    await page.evaluate(() => {
      for (const el of document.querySelectorAll<HTMLElement>(
        ".driver-popover-close-btn"
      ))
        el.click();
    });
    await sleep(300);
    const file = join(outDir, `${name}-${vp}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(`✓ ${name}-${vp} (${page.url().replace(base, "")})`);
  }
}

if (problems.length) {
  console.log("\nPROBLEMER:");
  for (const p of [...new Set(problems)]) console.log(p);
}
await browser.close();
process.exit(0);
