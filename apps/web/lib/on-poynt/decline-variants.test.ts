import { describe, expect, test } from "bun:test";
import { parseDeclineVariants } from "./decline-variants";

describe("parseDeclineVariants", () => {
  test("tre varianter med overskrifter", () => {
    const variants = parseDeclineVariants(
      "## Kort og direkte\nNei takk.\n\n## Varm og personlig\nTusen takk, men nei.\n\n## Med alternativ\nIkke nå, men prøv Kari."
    );
    expect(variants.map((v) => v.id)).toEqual(["kort", "varm", "alternativ"]);
    expect(variants.map((v) => v.label)).toEqual([
      "Kort",
      "Varm",
      "Med alternativ",
    ]);
    expect(variants[0]?.content).toBe("Nei takk.");
  });

  test("innledning og skillelinjer blir ikke en egen fane", () => {
    // Slik svarte modellen 28.11.2026: «---» før første overskrift og mellom
    // variantene ga en tom fane som også het «Kort».
    const variants = parseDeclineVariants(
      "---\n\n## Kort\nVi tar ikke på oss gratisarbeid.\n\n---\n\n## Varm\nTakk for at dere tenkte på oss.\n\n---\n\n## Med alternativ\nVi kan ta et betalt forprosjekt.\n\n---"
    );
    expect(variants).toHaveLength(3);
    expect(variants.map((v) => v.id)).toEqual(["kort", "varm", "alternativ"]);
    for (const v of variants) expect(v.content).not.toContain("---");
  });

  test("analysen modellen skriver først er ikke et svar", () => {
    // Slik svarte modellen uten valgt situasjonstype (28.11.2026): analysen
    // havnet i «Kort»-fanen, og «Kopier tekst» kopierte den.
    const variants = parseDeclineVariants(
      "## Analyse av meldingen\n**Hva ber Marte om?** Gratis arbeid.\n**Tone:** Uformell.\n\n---\n\n## Variant 1: Kort og direkte\nNei takk, **dessverre**.\n\n## Variant 2: Varm og personlig\nTakk for at du spør.\n\n## Variant 3: Med alternativ\nPrøv Kari."
    );
    expect(variants.map((v) => v.id)).toEqual(["kort", "varm", "alternativ"]);
    expect(variants[0]?.content).toBe("Nei takk, dessverre.");
    for (const v of variants) expect(v.content).not.toContain("Marte");
  });

  test("id-ene er alltid unike", () => {
    const variants = parseDeclineVariants(
      "## Kort\nA\n\n## Kort og varm\nB\n\n## Kort igjen\nC"
    );
    const ids = variants.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("ukjente overskrifter følger rekkefølgen", () => {
    const variants = parseDeclineVariants(
      "## Variant 1\nA\n\n## Variant 2\nB\n\n## Variant 3\nC"
    );
    expect(variants.map((v) => v.id)).toEqual(["kort", "varm", "alternativ"]);
  });

  test("svar uten overskrifter blir én variant", () => {
    const variants = parseDeclineVariants("Takk for forespørselen, men nei.");
    expect(variants).toHaveLength(1);
    expect(variants[0]?.content).toBe("Takk for forespørselen, men nei.");
  });

  test("tomt svar gir ingen varianter", () => {
    expect(parseDeclineVariants("  \n---\n ")).toEqual([]);
  });
});
