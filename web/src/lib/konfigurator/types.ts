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

export type Bedingung<Wert extends string = string> = {
  familienleistung: FamilienleistungSlug;
  /** Number of the Voraussetzung: all must be met; if Bedingungen share one, one of them is enough */
  voraussetzung: number;
  fakt: Fakt<Wert>;
  /** NoInfer: Wert is taken from fakt only, so only its werte are allowed */
  passendeWerte: NoInfer<Wert>[];
  fundstelle: string;
};

export type Aufgabe = {
  id: number;
  titel: string;
  abschnitt: "vor-der-geburt" | "nach-der-geburt";
  familienleistung?: FamilienleistungSlug;
};
