import type { FamilienleistungSlug } from "./data";

export type Antwortoption<Wert extends string = string> = {
  wert: Wert;
  beschriftung: string;
};

export type Fakt<Wert extends string = string> = {
  schluessel: string;
  frage: string;
  antwortoptionen: Antwortoption<Wert>[];
};

export type Bedingung = {
  fakt: Fakt;
  passendeWerte: string[];
  fundstelle: string;
};

/**
 * All Voraussetzungen of a Familienleistung must be met.
 * Within one Voraussetzung, one of its Bedingungen is enough.
 */
export type Voraussetzung = Bedingung[];

export type Aufgabe = {
  id: number;
  titel: string;
  abschnitt: "vor-der-geburt" | "nach-der-geburt";
  familienleistung?: FamilienleistungSlug;
};
