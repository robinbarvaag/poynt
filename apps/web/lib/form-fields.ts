/**
 * Oppslag i form-builder-innsendinger.
 *
 * Feltnavnene («Navn» under hvert felt i admin) kan endres av Susanne, og hun
 * skriver dem gjerne som vanlig tekst: «din epost», «ditt navn», «om
 * bedriften». Koden leter etter faste navn, så oppslaget må tåle mellomrom,
 * bindestrek, understrek og store bokstaver — ellers forsvinner innsendingen
 * stille. Det skjedde med medlemskapssøknaden 15.12.2026: «din epost» ble ikke
 * funnet som «dinepost», og søknaden ble verken lagret eller varslet.
 */

export type SubmissionEntry = {
  field?: string | null;
  value?: string | null;
};

/** «Din e-post», «din_epost» og «dinepost» blir alle «dinepost». */
export function normalizeFieldName(name: string): string {
  return name
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^a-z0-9æøå]/g, "");
}

/**
 * Lag en oppslagsfunksjon: `get(["dinepost", "epost"])` gir første ikke-tomme
 * verdi blant navnene, i den rekkefølgen de står.
 */
export function createFieldGetter(entries: SubmissionEntry[]) {
  const values = new Map<string, string>();
  for (const entry of entries) {
    const key = normalizeFieldName(entry.field ?? "");
    const value = (entry.value ?? "").trim();
    if (key && value && !values.has(key)) values.set(key, value);
  }
  return (names: string[]): string | undefined => {
    for (const name of names) {
      const value = values.get(normalizeFieldName(name));
      if (value) return value;
    }
    return undefined;
  };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Hvem som sendte inn: navn og e-post. Prøver de kjente feltnavnene først,
 * og faller tilbake på å lete — e-post er første verdi som ser ut som en
 * e-postadresse (men ikke fakturaadressen), navn er første felt med «navn» i
 * seg (men ikke bedriftsnavnet).
 */
export function findSubmitter(entries: SubmissionEntry[]): {
  name?: string;
  email?: string;
} {
  const get = createFieldGetter(entries);
  const find = (match: (field: string, value: string) => boolean) =>
    entries
      .map((entry) => ({
        field: normalizeFieldName(entry.field ?? ""),
        value: (entry.value ?? "").trim(),
      }))
      .find(({ field, value }) => value && match(field, value))?.value;

  const email =
    get(["dinepost", "epost", "email", "epostadresse"]) ??
    find(
      (field, value) => EMAIL_PATTERN.test(value) && !field.includes("faktura")
    );
  const name =
    get(["fulltnavn", "dittnavn", "navn", "name"]) ??
    find((field) => field.includes("navn") && !field.includes("bedrift"));

  return { name, email };
}
