/**
 * Tredje avstemming av Boksalg mot Forlagssentralen (øyeblikksrapport Ordre
 * 09.12.2026, ISBN 9788230375334).
 *
 * Rapporten for hele året (01.01–09.12) ga kontert per kjede: Norli 527,
 * ARK 318, Biblioteksentralen 15, Akademika 3, Poynt AS 25 (+3 inngående).
 * Boksalg sto på Norli 373, ARK 307, bibliotek-innkjøp 11 og Akademika 2 —
 * altså tallene fra avstemming nr. 2. Rapporten for bare 06.11–09.12 ga
 * nøyaktig differansen (Norli 154, ARK 11, bibliotek 4, Akademika 1), så alt
 * som mangler er bestilt etter forrige runde. Radene under er den rapporten,
 * én per FS-kunde, med økningen i «Kontert» som antall.
 *
 * Poynt AS (906029) føres ikke — det er Susannes eget uttak (se
 * docs/BOKSALG.md, «Forlagssentralen er fasiten for innkjøp»).
 *
 * I prod ble to rader endret i admin 01.12.2026, og de rettes tilbake først:
 * Nygata 300 → 400 (Forlagssentralen har 300 kontert på kunde 4545 for hele
 * året — 400 teller 100 bøker som ikke finnes) og Akademika innkjøp → «annet»
 * (da faller de ut av returgrunnlaget). I dev står de allerede riktig.
 *
 * Deretter sjekkes det at basen står der avstemming nr. 2 slapp (per kanal,
 * uten radene fra dette skriptet). Gjør den ikke det, er noe annet ført for
 * hånd i mellomtiden — da stopper skriptet i stedet for å telle dobbelt.
 *
 * Kan kjøres flere ganger: en rad med samme referanse hoppes over.
 *
 *   # Tørrkjøring — viser hva som ville blitt gjort, skriver ingenting
 *   bun run --cwd apps/web payload run scripts/fix-book-sales-2026-12.ts
 *
 *   # Gjør endringene
 *   bun run --cwd apps/web payload run scripts/fix-book-sales-2026-12.ts apply
 */
import type { BookSale } from "@/payload-types";
import config from "@payload-config";
import { getPayload } from "payload";

type Channel = BookSale["channel"];

const REPORT = "Forlagssentralen, øyeblikksrapport Ordre 09.12.2026";
/** Rapporten viser ikke ordredato — radene dateres til rapportdagen. */
const REPORT_DAY = "2026-12-09T00:00:00.000Z";
const SUFFIX = "(09.12.2026)";

/** Rader som er endret for hånd siden avstemming nr. 2, og hva de skal være. */
const CORRECTIONS: {
  label: string;
  matches: (row: BookSale) => boolean;
  after: Partial<Pick<BookSale, "copies" | "saleSource" | "notes">>;
}[] = [
  {
    label: "Norli Nygata 400 → 300",
    matches: (row) =>
      row.channel === "norli" &&
      row.saleSource === "innkjop" &&
      row.copies === 400 &&
      (row.reference ?? "").concat(row.notes ?? "").includes("4545"),
    after: {
      copies: 300,
      notes: `${REPORT}: 300 kontert på kunde 4545 Norli Nygata for hele 2026. Rettet fra 400 (endret i admin 01.12.2026).`,
    },
  },
  {
    label: "Akademika Stavanger «annet» → innkjøp",
    matches: (row) =>
      row.channel === "akademika" &&
      row.saleSource !== "innkjop" &&
      (row.reference ?? "").includes("4286"),
    after: { saleSource: "innkjop" },
  },
];

/** Det avstemming nr. 2 (05.11.2026) etterlot, per kanal og salgstype. */
const BASELINE: { channel: Channel; sources: string[]; copies: number }[] = [
  { channel: "norli", sources: ["innkjop", "forhandssalg"], copies: 373 },
  { channel: "ark", sources: ["innkjop"], copies: 307 },
  { channel: "bibliotek", sources: ["innkjop"], copies: 11 },
  { channel: "akademika", sources: ["innkjop"], copies: 2 },
];

/** [kanal, økning i «Kontert» 06.11–09.12, FS-kundenummer, navn] */
const NEW_ROWS: [Channel, number, string, string][] = [
  ["bibliotek", 4, "35", "Biblioteksentralen"],
  ["norli", 2, "381", "Norli Eldorado"],
  ["norli", 8, "558", "Norli Universitetsgata"],
  ["norli", 2, "1130", "Norli Røa Torg"],
  ["norli", 2, "1134", "Norli Paleet"],
  ["norli", 2, "1267", "Norli Bryn Senter"],
  ["norli", 2, "1279", "Norli Jessheim"],
  ["norli", 2, "1337", "Norli Nye Sandvika Storsenter"],
  ["norli", 4, "1341", "Norli Sandvika Storsenter"],
  ["norli", 2, "1370", "Norli Vinderen, Oslo"],
  ["norli", 2, "1379", "Norli Colosseum"],
  ["norli", 2, "1416", "Norli Kolbotn Torg"],
  ["norli", 2, "1445", "Norli Grünerløkka"],
  ["norli", 2, "1450", "Norli Tangen Senter"],
  ["norli", 4, "1457", "Norli Ski"],
  ["norli", 2, "1485", "Norli Storo Storsenter"],
  ["norli", 2, "1612", "Norli Nygaardsgate, Fredriksta"],
  ["norli", 2, "1673", "Norli Værstetorvet Fredrikstad"],
  ["norli", 2, "1872", "Norli Trekanten Senter"],
  ["norli", 2, "1880", "Norli CC-Gjøvik"],
  ["norli", 2, "1953", "Norli Triaden Lørenskog"],
  ["norli", 2, "2010", "Norli Strømmen storsenter"],
  ["norli", 4, "2013", "Norli Byporten"],
  ["norli", 4, "2017", "Norli CC-Vest"],
  ["norli", 4, "2019", "Norli Oslo City"],
  ["norli", 2, "2035", "Norli Bogstadveien 27"],
  ["norli", 2, "2135", "Norli Askimtorget"],
  ["norli", 2, "2228", "Norli Kongssenteret"],
  ["norli", 1, "2240", "Norli Køhn Halden"],
  ["norli", 2, "2315", "Norli Maxi Storsenter"],
  ["norli", 2, "2611", "Norli Storgata 61 Lillehammer"],
  ["norli", 2, "2852", "Norli Kuben"],
  ["norli", 2, "2879", "Norli CC Drammen"],
  ["norli", 2, "2933", "Norli Liertoppen"],
  ["ark", 2, "3030", "ARK Buskerud Storsenter"],
  ["norli", 2, "3034", "Norli Magasinet"],
  ["norli", 2, "3048", "Norli Gulskogen"],
  ["norli", 2, "3093", "Norli Alti Arendal"],
  ["norli", 2, "3451", "Norli M44"],
  ["norli", 2, "3646", "Norli Sørlandssenteret"],
  ["norli", 2, "3650", "Norli Stortorvet"],
  ["norli", 2, "3719", "Norli Hvaltorget"],
  ["norli", 4, "3778", "Norli Farmandstredet"],
  ["ark", 3, "3832", "ARK Stavanger Lufthavn"],
  ["norli", 2, "3883", "Norli Bellevuesenteret"],
  ["norli", 2, "4081", "Norli Knarvik"],
  ["norli", 2, "4090", "Norli Amfi Madla"],
  ["norli", 2, "4170", "Norli Lagunen"],
  ["ark", 4, "4332", "ARK Prostebakken Stavanger"],
  ["ark", 2, "4348", "ARK M44 Bryne"],
  ["norli", 2, "4352", "Norli Jærhagen"],
  ["norli", 2, "4430", "Norli Bergen Storsenter"],
  ["norli", 4, "4472", "Norli Kvadrat"],
  ["norli", 2, "4612", "Norli Markens gate"],
  ["norli", 2, "4867", "Norli Oddensenteret"],
  ["norli", 2, "4871", "Norli Galleriet"],
  ["norli", 2, "4987", "Norli Førde Torg"],
  ["norli", 7, "5023", "Norli Strandgaten"],
  ["norli", 4, "5053", "Norli Nordre gate"],
  ["norli", 2, "5085", "Norli Sletten"],
  ["norli", 2, "5101", "Norli Byåsen"],
  ["norli", 2, "5551", "Norli Solsiden Kjøpesenter"],
  ["akademika", 1, "5665", "Akademika netthandel"],
  ["norli", 2, "6015", "Norli Ålesund Storsenter"],
  ["norli", 2, "6028", "Norli Amfi Moa Øst"],
  ["norli", 2, "6100", "Norli Volda"],
  ["norli", 2, "6920", "Norli Haraldsgata"],
  ["norli", 2, "7041", "Norli City Lade"],
  ["norli", 2, "7734", "Norli Amneus Røros"],
  ["norli", 2, "8073", "Norli City Nord, Bodø"],
];

const apply = process.argv.slice(2).includes("apply");
console.log(
  `\n${apply ? "SKRIVER" : "TØRRKJØRING"} — Boksalg mot Forlagssentralen 09.12.2026\n`
);

const payload = await getPayload({ config });
const { docs } = await payload.find({
  collection: "book-sales",
  limit: 2000,
  depth: 0,
  pagination: false,
});
const rows = docs as BookSale[];

// ---- Rett radene som er endret for hånd --------------------------------------
let corrected = 0;
for (const correction of CORRECTIONS) {
  const hits = rows.filter(correction.matches);
  if (hits.length === 0) {
    console.log(`-- ${correction.label}: står allerede riktig`);
    continue;
  }
  if (hits.length > 1) {
    console.log(
      `?? ${correction.label}: ${hits.length} rader passer — rett for hånd i admin.`
    );
    process.exit(1);
  }
  const [row] = hits;
  console.log(`>> ${correction.label}: rad ${row.id}`);
  // Regn videre som om rettingen var gjort, også i tørrkjøringen.
  Object.assign(row, correction.after);
  if (apply) {
    await payload.update({
      collection: "book-sales",
      id: row.id,
      data: correction.after,
    });
  }
  corrected += 1;
}
console.log("");

const references = new Set(rows.map((row) => row.reference ?? ""));
const ours = (row: BookSale) => (row.reference ?? "").endsWith(SUFFIX);

// ---- Står basen der forrige avstemming slapp? -----------------------------
let baselineOk = true;
for (const base of BASELINE) {
  const sum = rows
    .filter(
      (row) =>
        !ours(row) &&
        row.channel === base.channel &&
        base.sources.includes(row.saleSource)
    )
    .reduce((total, row) => total + row.copies, 0);
  const ok = sum === base.copies;
  if (!ok) baselineOk = false;
  console.log(
    `${ok ? "ok" : "??"} ${base.channel}: ${sum} i Boksalg, forventet ${base.copies}`
  );
}
if (!baselineOk) {
  console.log(
    "\nBoksalg står ikke der avstemming nr. 2 slapp. Noe er ført for hånd siden — sjekk radene i admin før skriptet kjøres, ellers telles bøker to ganger."
  );
  process.exit(1);
}

// ---- Nye rader --------------------------------------------------------------
let done = 0;
let skipped = 0;
const perChannel = new Map<string, number>();

for (const [channel, copies, customer, name] of NEW_ROWS) {
  const reference = `FS ${customer} ${name} (+${copies}) ${SUFFIX}`;
  if (references.has(reference)) {
    skipped += 1;
    continue;
  }
  perChannel.set(channel, (perChannel.get(channel) ?? 0) + copies);
  console.log(`++ ${reference}: ${copies} på ${channel}, innkjøp`);
  if (apply) {
    await payload.create({
      collection: "book-sales",
      data: {
        date: REPORT_DAY,
        copies,
        channel,
        saleSource: "innkjop",
        reference,
        notes: `${REPORT}: +${copies} kontert på kunde ${customer} siden 06.11.2026. Dato er rapportdato, ikke ordredato.`,
      },
    });
  }
  done += 1;
}

console.log(
  `\n${apply ? "Rettet" : "Ville rettet"}: ${corrected} · ${apply ? "lagt inn" : "ville lagt inn"}: ${done} rader (${[
    ...perChannel,
  ]
    .map(([channel, copies]) => `${channel} +${copies}`)
    .join(", ")}) · finnes allerede: ${skipped}`
);
if (!apply && done + corrected > 0)
  console.log("Kjør med «apply» for å skrive.");
process.exit(0);
