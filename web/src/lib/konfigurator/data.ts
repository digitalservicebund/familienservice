import type { Condition, Fact, Familienleistung, Task } from "./types";

// Keeps the values as literal types ("ja" | "nein") instead of string
function defineFact<Value extends string>(fact: Fact<Value>): Fact<Value> {
  return fact;
}

function defineCondition<Value extends string>(
  fact: Fact<Value>,
  // NoInfer: don't infer 'Value' from 'matchingValues', only check them against it
  matchingValues: NoInfer<Value>[],
): Condition {
  return { fact, matchingValues };
}

const rolle = defineFact({
  key: "rolle",
  question: "Wer sind Sie für das Kind?",
  answerOptions: [
    { value: "schwanger-entbunden", label: "Schwanger bzw. entbunden" },
    { value: "anderer-elternteil", label: "Anderer Elternteil" },
  ],
});

const erwerbsart = defineFact({
  key: "erwerbsart",
  question: "Wie arbeiten Sie derzeit?",
  answerOptions: [
    { value: "angestellt", label: "Angestellt" },
    { value: "ausbildung", label: "Ausbildung" },
    { value: "selbststaendig", label: "Selbstständig" },
    { value: "verbeamtet", label: "Verbeamtet" },
    { value: "schule-studium", label: "Schule/Studium" },
    { value: "ohne-arbeit", label: "Ohne Arbeit" },
  ],
});

const krankengeldGesetzlich = defineFact({
  key: "krankengeld_gesetzlich",
  question: "Sind Sie gesetzlich versichert mit Anspruch auf Krankengeld?",
  answerOptions: [
    { value: "ja", label: "Ja" },
    { value: "nein", label: "Nein" },
  ],
});

const wohnsitzInDeutschland = defineFact({
  key: "wohnsitz_de",
  question: "Wohnen Sie in Deutschland?",
  answerOptions: [
    { value: "ja", label: "Ja" },
    { value: "nein", label: "Nein" },
  ],
});

const kindImHaushalt = defineFact({
  key: "kind_im_haushalt",
  question: "Wird das Kind bei Ihnen leben und werden Sie es selbst betreuen?",
  answerOptions: [
    { value: "ja", label: "Ja" },
    { value: "nein", label: "Nein" },
  ],
});

const arbeitszeit = defineFact({
  key: "arbeitszeit",
  question: "Wie viele Stunden pro Woche wollen Sie arbeiten, solange das Kind klein ist?",
  answerOptions: [
    { value: "gar-nicht", label: "Gar nicht" },
    { value: "bis-32-stunden", label: "Bis 32 Stunden" },
    { value: "mehr-als-32-stunden", label: "Mehr als 32 Stunden" },
  ],
});

const einkommen = defineFact({
  key: "einkommen",
  question: "Zu versteuerndes Einkommen im Jahr vor der Geburt (bei Paaren beide zusammen)?",
  answerOptions: [
    { value: "bis-175000", label: "Bis 175.000 €" },
    { value: "mehr-als-175000", label: "Mehr als 175.000 €" },
  ],
});

export const facts: Fact[] = [
  rolle,
  erwerbsart,
  krankengeldGesetzlich,
  wohnsitzInDeutschland,
  kindImHaushalt,
  arbeitszeit,
  einkommen,
];

const elterngeld: Familienleistung = {
  name: "Elterngeld",
  slug: "elterngeld", // Must match the slug from Strapi
  requirements: [
    [defineCondition(wohnsitzInDeutschland, ["ja"])],
    [defineCondition(kindImHaushalt, ["ja"])],
    [defineCondition(arbeitszeit, ["gar-nicht", "bis-32-stunden"])],
    [defineCondition(einkommen, ["bis-175000"])],
  ],
};

const elternzeit: Familienleistung = {
  name: "Elternzeit",
  slug: "elternzeit",
  requirements: [
    [defineCondition(erwerbsart, ["angestellt", "ausbildung"])],
    [defineCondition(kindImHaushalt, ["ja"])],
    [defineCondition(arbeitszeit, ["gar-nicht", "bis-32-stunden"])],
  ],
};

const mutterschutz: Familienleistung = {
  name: "Mutterschutz",
  slug: "mutterschutz",
  requirements: [
    [defineCondition(rolle, ["schwanger-entbunden"])],
    [defineCondition(erwerbsart, ["angestellt", "ausbildung", "schule-studium"])],
  ],
};

const mutterschaftsgeld: Familienleistung = {
  name: "Mutterschaftsgeld",
  slug: "mutterschaftsgeld",
  requirements: [
    [defineCondition(rolle, ["schwanger-entbunden"])],
    [
      defineCondition(erwerbsart, ["angestellt", "ausbildung"]),
      // OR
      defineCondition(krankengeldGesetzlich, ["ja"]),
    ],
  ],
};

export const familienleistungen: Familienleistung[] = [
  elterngeld,
  elternzeit,
  mutterschutz,
  mutterschaftsgeld,
];

export const tasks: Task[] = [
  { id: 1, title: "Frauenärztliche Praxis suchen", section: "before-birth" },
  { id: 2, title: "Hebamme suchen", section: "before-birth" },
  {
    id: 3,
    title: "Geburtseinrichtung suchen und Anmeldung der Geburt",
    section: "before-birth",
  },
  { id: 4, title: "Geburtsvorbereitungskurse besuchen", section: "before-birth" },
  { id: 5, title: "Kinderärztliche Praxis suchen", section: "before-birth" },
  {
    id: 6,
    title: "Mutterschaftsgeld beantragen",
    section: "before-birth",
    familienleistung: mutterschaftsgeld,
  },
  {
    id: 7,
    title: "Elterngeld planen",
    section: "before-birth",
    familienleistung: elterngeld,
  },
  { id: 8, title: "Vaterschaftsanerkennung", section: "before-birth" },
  { id: 9, title: "Sorgerechtserklärung", section: "before-birth" },
  { id: 10, title: "Kitaplatz oder Tagespflegeperson suchen", section: "before-birth" },
  { id: 11, title: "Anmeldung beim Standesamt", section: "after-birth" },
  { id: 12, title: "Anmeldung bei der Krankenkasse", section: "after-birth" },
  { id: 13, title: "Steuerliche Identifikationsnummer erhalten", section: "after-birth" },
  { id: 14, title: "Kindergeld beantragen", section: "after-birth" },
  {
    id: 15,
    title: "Elterngeld beantragen",
    section: "after-birth",
    familienleistung: elterngeld,
  },
  {
    id: 16,
    title: "Elternzeit beim Arbeitgeber anmelden",
    section: "after-birth",
    familienleistung: elternzeit,
  },
];
