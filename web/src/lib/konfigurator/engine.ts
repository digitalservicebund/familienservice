import { type FamilienleistungSlug, aufgaben, bedingungen } from "./data";
import type { Aufgabe, Bedingung } from "./types";

/** Fakt.schluessel -> chosen werte */
export type Antworten = Record<string, string[]>;

export type Ergebnis =
  | { status: "erfuellt" }
  | { status: "offen" }
  | { status: "nicht-erfuellt"; fundstelle: string };

export type Status = Ergebnis["status"];

function isErfuellt(bedingung: Bedingung, antworten: Antworten): boolean {
  return (antworten[bedingung.fakt.schluessel] ?? []).some((wert) =>
    bedingung.passendeWerte.includes(wert),
  );
}

/**
 * nicht-erfuellt as soon as all Bedingungen of a Voraussetzung are answered and none fits,
 * erfuellt if every Voraussetzung is met, offen otherwise.
 */
export function evaluateFamilienleistung(
  familienleistung: FamilienleistungSlug,
  antworten: Antworten,
): Ergebnis {
  const bedingungenJeVoraussetzung = Map.groupBy(
    bedingungen.filter((bedingung) => bedingung.familienleistung === familienleistung),
    (bedingung) => bedingung.voraussetzung,
  );

  let offen = false;

  // alternativen = the Bedingungen of one Voraussetzung
  for (const alternativen of bedingungenJeVoraussetzung.values()) {
    // One Bedingung fits -> Voraussetzung met, check the next one
    if (alternativen.some((bedingung) => isErfuellt(bedingung, antworten))) {
      continue;
    }

    // All answered, none fits -> Voraussetzung failed, the other Voraussetzungen don't matter
    if (alternativen.every((bedingung) => Object.hasOwn(antworten, bedingung.fakt.schluessel))) {
      return {
        status: "nicht-erfuellt",
        fundstelle: alternativen.map((bedingung) => bedingung.fundstelle).join(", "),
      };
    }

    // Some still unanswered -> may still be met; keep checking, a later one may fail
    offen = true;
  }

  // None failed -> offen if any is still open, otherwise all are met
  return { status: offen ? "offen" : "erfuellt" };
}

export function getRelevanteAufgaben(antworten: Antworten): Aufgabe[] {
  return aufgaben.filter(
    (aufgabe) =>
      // Aufgaben without a Familienleistung are always relevant
      !aufgabe.familienleistung ||
      // Otherwise relevant while the Voraussetzungen for its Familienleistung are erfuellt or still offen
      evaluateFamilienleistung(aufgabe.familienleistung, antworten).status !== "nicht-erfuellt",
  );
}
