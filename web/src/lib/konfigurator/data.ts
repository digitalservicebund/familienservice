import type { FamilienleistungKurz } from "../strapi";
import type { Aufgabe, Bedingung, Fakt } from "./types";

// Keeps the werte as literal types ("ungeboren" | …) instead of string
function defineFakt<Wert extends string>(fakt: Fakt<Wert>): Fakt<Wert> {
  return fakt;
}

// Allows only passendeWerte that are werte of the fakt
function defineBedingung<Wert extends string>(bedingung: Bedingung<Wert>): Bedingung {
  return bedingung;
}

export const familienleistungen = [
  { name: "Elterngeld", slug: "elterngeld" },
  { name: "Elternzeit", slug: "elternzeit" },
  { name: "Mutterschutz", slug: "mutterschutz" },
  { name: "Mutterschaftsgeld", slug: "mutterschaftsgeld" },
] as const satisfies readonly FamilienleistungKurz[];

export type FamilienleistungSlug = (typeof familienleistungen)[number]["slug"];
const kindAlter = defineFakt({
  schluessel: "kind_alter",
  frage: "Wie alt ist Ihr Kind?",
  antwortoptionen: [
    { wert: "ungeboren", beschriftung: "Noch nicht geboren" },
    { wert: "unter-4-monate", beschriftung: "Jünger als 4 Monate" },
    { wert: "4-bis-31-monate", beschriftung: "4 bis 31 Monate" },
    { wert: "32-monate-bis-7-jahre", beschriftung: "32 Monate bis 7 Jahre" },
    { wert: "ab-8-jahre", beschriftung: "8 Jahre oder älter" },
  ],
});

const rolle = defineFakt({
  schluessel: "rolle",
  frage: "Wer sind Sie für das Kind?",
  antwortoptionen: [
    { wert: "schwanger-entbunden", beschriftung: "Schwanger bzw. entbunden" },
    { wert: "anderer-elternteil", beschriftung: "Anderer Elternteil" },
  ],
});

const erwerbsart = defineFakt({
  schluessel: "erwerbsart",
  frage: "Wie arbeiten Sie derzeit?",
  antwortoptionen: [
    { wert: "angestellt", beschriftung: "Angestellt" },
    { wert: "ausbildung", beschriftung: "Ausbildung" },
    { wert: "selbststaendig", beschriftung: "Selbstständig" },
    { wert: "verbeamtet", beschriftung: "Verbeamtet" },
    { wert: "schule-studium", beschriftung: "Schule/Studium" },
    { wert: "ohne-arbeit", beschriftung: "Ohne Arbeit" },
  ],
});

const krankengeldGesetzlich = defineFakt({
  schluessel: "krankengeld_gesetzlich",
  frage: "Sind Sie gesetzlich versichert mit Anspruch auf Krankengeld?",
  antwortoptionen: [
    { wert: "ja", beschriftung: "Ja" },
    { wert: "nein", beschriftung: "Nein" },
  ],
});

const wohnsitzDe = defineFakt({
  schluessel: "wohnsitz_de",
  frage: "Wohnen Sie in Deutschland?",
  antwortoptionen: [
    { wert: "ja", beschriftung: "Ja" },
    { wert: "nein", beschriftung: "Nein" },
  ],
});

const kindImHaushalt = defineFakt({
  schluessel: "kind_im_haushalt",
  frage: "Lebt das Kind bei Ihnen und betreuen Sie es selbst?",
  antwortoptionen: [
    { wert: "ja", beschriftung: "Ja" },
    { wert: "nein", beschriftung: "Nein" },
  ],
});

const arbeitszeit = defineFakt({
  schluessel: "arbeitszeit",
  frage: "Wie viele Stunden pro Woche wollen Sie arbeiten, solange das Kind klein ist?",
  antwortoptionen: [
    { wert: "gar-nicht", beschriftung: "Gar nicht" },
    { wert: "bis-32-stunden", beschriftung: "Bis 32 Stunden" },
    { wert: "mehr-als-32-stunden", beschriftung: "Mehr als 32 Stunden" },
  ],
});

const einkommen = defineFakt({
  schluessel: "einkommen",
  frage: "Zu versteuerndes Einkommen im Jahr vor der Geburt (bei Paaren beide zusammen)?",
  antwortoptionen: [
    { wert: "bis-175000", beschriftung: "Bis 175.000 €" },
    { wert: "mehr-als-175000", beschriftung: "Mehr als 175.000 €" },
  ],
});

export const fakten: Fakt[] = [
  kindAlter,
  rolle,
  erwerbsart,
  krankengeldGesetzlich,
  wohnsitzDe,
  kindImHaushalt,
  arbeitszeit,
  einkommen,
];

export const bedingungen: Bedingung[] = [
  defineBedingung({
    familienleistung: "elterngeld",
    voraussetzung: 1,
    fakt: kindAlter,
    passendeWerte: ["ungeboren", "unter-4-monate", "4-bis-31-monate"],
    fundstelle: "§ 4 Abs. 1 BEEG",
  }),
  defineBedingung({
    familienleistung: "elterngeld",
    voraussetzung: 2,
    fakt: wohnsitzDe,
    passendeWerte: ["ja"],
    fundstelle: "§ 1 Abs. 1 Nr. 1 BEEG",
  }),
  defineBedingung({
    familienleistung: "elterngeld",
    voraussetzung: 3,
    fakt: kindImHaushalt,
    passendeWerte: ["ja"],
    fundstelle: "§ 1 Abs. 1 Nr. 2, 3 BEEG",
  }),
  defineBedingung({
    familienleistung: "elterngeld",
    voraussetzung: 4,
    fakt: arbeitszeit,
    passendeWerte: ["gar-nicht", "bis-32-stunden"],
    fundstelle: "§ 1 Abs. 1 Nr. 4, Abs. 6 BEEG",
  }),
  defineBedingung({
    familienleistung: "elterngeld",
    voraussetzung: 5,
    fakt: einkommen,
    passendeWerte: ["bis-175000"],
    fundstelle: "§ 1 Abs. 8 BEEG",
  }),
  defineBedingung({
    familienleistung: "elternzeit",
    voraussetzung: 1,
    fakt: erwerbsart,
    passendeWerte: ["angestellt", "ausbildung"],
    fundstelle: "§ 15 Abs. 1, § 20 Abs. 1 BEEG",
  }),
  defineBedingung({
    familienleistung: "elternzeit",
    voraussetzung: 2,
    fakt: kindAlter,
    passendeWerte: ["ungeboren", "unter-4-monate", "4-bis-31-monate", "32-monate-bis-7-jahre"],
    fundstelle: "§ 15 Abs. 2 BEEG",
  }),
  defineBedingung({
    familienleistung: "elternzeit",
    voraussetzung: 3,
    fakt: kindImHaushalt,
    passendeWerte: ["ja"],
    fundstelle: "§ 15 Abs. 1 BEEG",
  }),
  defineBedingung({
    familienleistung: "elternzeit",
    voraussetzung: 4,
    fakt: arbeitszeit,
    passendeWerte: ["gar-nicht", "bis-32-stunden"],
    fundstelle: "§ 15 Abs. 4 BEEG",
  }),
  defineBedingung({
    familienleistung: "mutterschutz",
    voraussetzung: 1,
    fakt: rolle,
    passendeWerte: ["schwanger-entbunden"],
    fundstelle: "§ 1 MuSchG",
  }),
  defineBedingung({
    familienleistung: "mutterschutz",
    voraussetzung: 2,
    fakt: erwerbsart,
    passendeWerte: ["angestellt", "ausbildung", "schule-studium"],
    fundstelle: "§ 1 Abs. 2 MuSchG",
  }),
  defineBedingung({
    familienleistung: "mutterschutz",
    voraussetzung: 3,
    fakt: kindAlter,
    passendeWerte: ["ungeboren", "unter-4-monate"],
    fundstelle: "§ 17 Abs. 1 Nr. 3 MuSchG",
  }),
  defineBedingung({
    familienleistung: "mutterschaftsgeld",
    voraussetzung: 1,
    fakt: rolle,
    passendeWerte: ["schwanger-entbunden"],
    fundstelle: "§§ 19, 20 MuSchG",
  }),
  defineBedingung({
    familienleistung: "mutterschaftsgeld",
    voraussetzung: 2,
    fakt: kindAlter,
    passendeWerte: ["ungeboren", "unter-4-monate"],
    fundstelle: "§ 3 Abs. 2 MuSchG",
  }),
  defineBedingung({
    familienleistung: "mutterschaftsgeld",
    voraussetzung: 3,
    fakt: erwerbsart,
    passendeWerte: ["angestellt", "ausbildung"],
    fundstelle: "§§ 19, 20 MuSchG",
  }),
  defineBedingung({
    familienleistung: "mutterschaftsgeld",
    voraussetzung: 3,
    fakt: krankengeldGesetzlich,
    passendeWerte: ["ja"],
    fundstelle: "§ 24i Abs. 1 SGB V",
  }),
];

export const aufgaben: Aufgabe[] = [
  { id: 1, titel: "Frauenärztliche Praxis suchen", abschnitt: "vor-der-geburt" },
  { id: 2, titel: "Hebamme suchen", abschnitt: "vor-der-geburt" },
  {
    id: 3,
    titel: "Geburtseinrichtung suchen und Anmeldung der Geburt",
    abschnitt: "vor-der-geburt",
  },
  { id: 4, titel: "Geburtsvorbereitungskurse besuchen", abschnitt: "vor-der-geburt" },
  { id: 5, titel: "Kinderärztliche Praxis suchen", abschnitt: "vor-der-geburt" },
  {
    id: 6,
    titel: "Mutterschaftsgeld beantragen",
    abschnitt: "vor-der-geburt",
    familienleistung: "mutterschaftsgeld",
  },
  {
    id: 7,
    titel: "Elterngeld planen",
    abschnitt: "vor-der-geburt",
    familienleistung: "elterngeld",
  },
  { id: 8, titel: "Vaterschaftsanerkennung", abschnitt: "vor-der-geburt" },
  { id: 9, titel: "Sorgerechtserklärung", abschnitt: "vor-der-geburt" },
  { id: 10, titel: "Kitaplatz oder Tagespflegeperson suchen", abschnitt: "vor-der-geburt" },
  { id: 11, titel: "Anmeldung beim Standesamt", abschnitt: "nach-der-geburt" },
  { id: 12, titel: "Anmeldung bei der Krankenkasse", abschnitt: "nach-der-geburt" },
  { id: 13, titel: "Steuerliche Identifikationsnummer erhalten", abschnitt: "nach-der-geburt" },
  { id: 14, titel: "Kindergeld beantragen", abschnitt: "nach-der-geburt" },
  {
    id: 15,
    titel: "Elterngeld beantragen",
    abschnitt: "nach-der-geburt",
    familienleistung: "elterngeld",
  },
  {
    id: 16,
    titel: "Elternzeit beim Arbeitgeber anmelden",
    abschnitt: "nach-der-geburt",
    familienleistung: "elternzeit",
  },
];
