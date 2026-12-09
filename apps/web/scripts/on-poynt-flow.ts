/**
 * Kjør en liten handlingsflyt (klikk, skriv, les av) på en On Poynt-side i den
 * innloggede nettleserprofilen fra on-poynt-shots.ts — for å teste verktøyene
 * ende til ende slik et medlem bruker dem.
 *
 *   bun apps/web/scripts/on-poynt-flow.ts <profilmappe> <sti> <flyt.mjs> [skjermbilde.png]
 *
 * Flyt-fila eksporterer `default async (page) => resultat` (Puppeteer-side).
 * Resultatet skrives som JSON; konsollfeil og HTTP ≥ 400 listes under PROBLEMER.
 * SHOT_WIDTH=390 gir mobilvisning. Logg inn først ved å kjøre on-poynt-shots.ts
 * med utmappe <profilmappe>/noe (profilen ligger i <profilmappe>/chrome-profil).
 */
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer";

const [profileRoot, path, jsFile, shot] = process.argv.slice(2);
if (!profileRoot || !path || !jsFile) throw new Error("mangler argumenter");
const base = "http://localhost:3000";

const browser = await puppeteer.launch({
  headless: true,
  userDataDir: join(profileRoot, "chrome-profil"),
  args: ["--window-size=1440,900"],
});
const page = await browser.newPage();
const width = Number(process.env.SHOT_WIDTH ?? 1440);
await page.setViewport({ width, height: 900, isMobile: width < 600 });
const problems: string[] = [];
page.on("console", (msg) => {
  if (msg.type() === "error" && !msg.text().includes("SSL modes"))
    problems.push(`console: ${msg.text().slice(0, 400)}`);
});
page.on("pageerror", (err) =>
  problems.push(`pageerror: ${String(err).slice(0, 400)}`)
);
page.on("response", (res) => {
  if (res.status() >= 400)
    problems.push(`${res.status()} ${res.url().slice(0, 200)}`);
});

await page.goto(`${base}${path}`, {
  waitUntil: "networkidle2",
  timeout: 180_000,
});
const mod = await import(pathToFileURL(resolve(jsFile)).href);
try {
  const result = await mod.default(page);
  if (result !== undefined) console.log(JSON.stringify(result, null, 2));
} catch (err) {
  console.log(`FEIL i flyt: ${String(err)}`);
}
if (shot) await page.screenshot({ path: shot, fullPage: true });
if (problems.length) {
  console.log("\nPROBLEMER:");
  for (const p of [...new Set(problems)]) console.log(p);
}
await browser.close();
process.exit(0);
