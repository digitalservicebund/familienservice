import { describe, expect, it } from "vitest";

import { aufgaben, fakten, voraussetzungen } from "../src/lib/konfigurator/data";

const bedingungen = Object.values(voraussetzungen).flat(2);

describe("Konfigurator-Daten", () => {
  it("has unique keys", () => {
    const eindeutig = (schluessel: unknown[]) => new Set(schluessel).size === schluessel.length;

    expect(eindeutig(fakten.map((fakt) => fakt.schluessel))).toBe(true);
    for (const fakt of fakten) {
      expect(
        eindeutig(fakt.antwortoptionen.map((antwortoption) => antwortoption.wert)),
        fakt.schluessel,
      ).toBe(true);
    }
    expect(eindeutig(aufgaben.map((aufgabe) => aufgabe.id))).toBe(true);
  });

  it("asks every Fakt a Bedingung depends on", () => {
    for (const bedingung of bedingungen) expect(fakten).toContain(bedingung.fakt);
  });

  it("has passende Werte for every Bedingung", () => {
    for (const bedingung of bedingungen) {
      const name = `${bedingung.fakt.schluessel} (${bedingung.fundstelle})`;
      expect(bedingung.passendeWerte, name).not.toHaveLength(0);
    }
  });
});
