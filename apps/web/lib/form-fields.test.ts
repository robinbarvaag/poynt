import { describe, expect, test } from "bun:test";
import {
  createFieldGetter,
  findSubmitter,
  normalizeFieldName,
} from "./form-fields";

describe("normalizeFieldName", () => {
  test("tåler mellomrom, bindestrek, understrek og store bokstaver", () => {
    expect(normalizeFieldName("din epost")).toBe("dinepost");
    expect(normalizeFieldName("Din E-post")).toBe("dinepost");
    expect(normalizeFieldName("din_epost")).toBe("dinepost");
    expect(normalizeFieldName("Målgruppe")).toBe("målgruppe");
  });
});

describe("createFieldGetter", () => {
  const get = createFieldGetter([
    { field: "om bedriften", value: "test" },
    { field: "fakturaepost", value: "" },
    { field: "Bedriftsnavn", value: " Poynt AS " },
  ]);

  test("finner felt uansett skrivemåte", () => {
    expect(get(["ombedriften"])).toBe("test");
    expect(get(["bedriftsnavn"])).toBe("Poynt AS");
  });

  test("tomme verdier regnes som manglende", () => {
    expect(get(["fakturaepost"])).toBeUndefined();
  });

  test("første navn med verdi vinner", () => {
    expect(get(["finnesikke", "bedriftsnavn"])).toBe("Poynt AS");
  });
});

describe("findSubmitter", () => {
  test("Susannes omdøpte søknadsskjema (15.12.2026)", () => {
    expect(
      findSubmitter([
        { field: "ditt navn", value: "Susanne" },
        { field: "din epost", value: "susanne@example.no" },
        { field: "bedriftsnavn", value: "Poynt AS" },
        { field: "fakturaepost", value: "faktura@example.no" },
      ])
    ).toEqual({ name: "Susanne", email: "susanne@example.no" });
  });

  test("ukjente feltnavn: leter fram e-post, men aldri fakturaadressen", () => {
    expect(
      findSubmitter([
        { field: "bedriftsnavn", value: "Poynt AS" },
        { field: "fakturaepost", value: "faktura@example.no" },
        { field: "kontaktperson navn", value: "Kari" },
        { field: "hvor når vi deg", value: "kari@example.no" },
      ])
    ).toEqual({ name: "Kari", email: "kari@example.no" });
  });

  test("ingen e-post å finne", () => {
    expect(
      findSubmitter([{ field: "fakturaepost", value: "faktura@example.no" }])
    ).toEqual({ name: undefined, email: undefined });
  });
});
