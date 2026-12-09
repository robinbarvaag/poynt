export type DeclineVariantId = "kort" | "varm" | "alternativ";

export interface DeclineVariant {
  /** Unik fane-id. De tre kjente variantene har faste id-er (brukes i sporing). */
  id: string;
  label: string;
  content: string;
}

const KNOWN: { id: DeclineVariantId; label: string; match: RegExp }[] = [
  { id: "kort", label: "Kort", match: /kort/i },
  { id: "varm", label: "Varm", match: /varm|personlig/i },
  { id: "alternativ", label: "Med alternativ", match: /alternativ|åpen/i },
];

/**
 * Overskrifter som IKKE er et svar: når medlemmet lar AI-en finne
 * situasjonstypen selv, ber prompten den «analysere først», og modellen skriver
 * gjerne analysen ut under en egen overskrift («## Analyse av meldingen»).
 */
const NOT_A_VARIANT = /analyse|vurdering av|oppsummering/i;

/**
 * Rydder en variant til ren tekst som kan limes rett inn i en e-post:
 * skillelinjer (`---`) ut, og markdown-utheving (`**fet**`) pakket opp.
 */
function stripSeparators(text: string): string {
  return text
    .split("\n")
    .filter((line) => !/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line))
    .join("\n")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .trim();
}

/**
 * Deler AI-svaret fra «Si nei med stil» i varianter. Modellen svarer i
 * markdown med én `## Overskrift` per variant, men pynter gjerne med en
 * innledning og `---`-skillelinjer. Uten opprydding ble innledningen en egen
 * (tom) fane som het «Kort» — to faner med samme navn og nøkkel.
 *
 * - Tekst før første overskrift kastes (når det finnes overskrifter).
 * - Analyse-seksjoner («## Analyse av meldingen») er ikke et svar og kastes.
 * - Skillelinjer fjernes, tomme varianter droppes.
 * - Id-ene er unike: ukjente/dupliserte overskrifter får `variant-n`.
 */
export function parseDeclineVariants(result: string): DeclineVariant[] {
  const text = result.replace(/\r\n/g, "\n");
  const sections = text.split(/^##\s+/m);
  const hasHeadings = sections.length > 1;

  // Ingen overskrifter: hele svaret er én variant.
  if (!hasHeadings) {
    const content = stripSeparators(text);
    return content ? [{ id: "kort", label: "Svar", content }] : [];
  }

  const used = new Set<string>();
  const variants: DeclineVariant[] = [];

  for (const section of sections.slice(1)) {
    const [titleLine = "", ...rest] = section.split("\n");
    const content = stripSeparators(rest.join("\n"));
    if (!content) continue;

    const title = titleLine.replace(/[#*_:]/g, "").trim();
    if (NOT_A_VARIANT.test(title)) continue;
    const known =
      KNOWN.find((k) => k.match.test(title) && !used.has(k.id)) ??
      // Ukjent overskrift: fall tilbake på rekkefølgen (kort → varm → alternativ).
      (KNOWN.some((k) => k.match.test(title))
        ? undefined
        : KNOWN.find((k) => !used.has(k.id)));

    const id = known?.id ?? `variant-${variants.length + 1}`;
    used.add(id);
    variants.push({
      id,
      label: known?.label ?? (title || `Variant ${variants.length + 1}`),
      content,
    });
  }

  return variants;
}
