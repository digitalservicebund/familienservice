import type { Condition, Expression, Fact, Rule, Task } from "./types";

// Keeps the values as literal types ("ja" | "nein") instead of string
function defineFact<Value extends string>(fact: Fact<Value>): Fact<Value> {
  return fact;
}

/** At least one of the values is chosen, e.g. is(familie, ["paar", "getrennt"]) */
function is<Value extends string>(
  fact: Fact<Value>,
  // NoInfer: don't infer 'Value' from 'matchingValues', only check them against it
  matchingValues: NoInfer<Value>[],
): Condition {
  return { fact, matchingValues };
}

function all(...expressions: Expression[]): Expression {
  return { all: expressions };
}

function any(...expressions: Expression[]): Expression {
  return { any: expressions };
}

function not(expression: Expression): Expression {
  return { not: expression };
}

//
// Questions
//
const kindGeboren = defineFact({
  key: "kind_geboren",
  question: "Ist das Kind schon geboren?",
  type: "single",
  answerOptions: [
    { value: "ja", label: "Ja" },
    { value: "nein", label: "Noch nicht" },
  ],
});

const bezugsdatum = defineFact({
  key: "bezugsdatum",
  question: "Geburtsdatum bzw. errechneter Entbindungstermin",
  questionBeforeBirth: "Wann ist der errechnete Geburtstermin?",
  questionAfterBirth: "Wann wurde Ihr Kind geboren?",
  type: "date",
  answerOptions: [],
});

const familie = defineFact({
  key: "familie",
  question: "Wie ist Ihre Familiensituation?",
  type: "single",
  answerOptions: [
    { value: "verheiratet", label: "Wir sind verheiratet" },
    { value: "paar", label: "Wir sind ein Paar, aber nicht verheiratet" },
    {
      value: "zwei_muetter",
      label: "Wir sind zwei Mütter (verheiratet oder nicht)",
    },
    { value: "getrennt", label: "Wir sind getrennt, kümmern uns aber beide" },
    { value: "allein", label: "Ich bin alleinerziehend" },
    { value: "keine_angabe", label: "Möchte ich nicht sagen" },
  ],
});

const erwerbOptions = [
  { value: "angestellt", label: "Angestellt (Voll- oder Teilzeit)" },
  { value: "minijob", label: "Minijob" },
  { value: "ausbildung", label: "In Ausbildung" },
  { value: "studium", label: "Im Studium / in der Schule" },
  { value: "beamtet", label: "Verbeamtet" },
  { value: "selbststaendig", label: "Selbstständig" },
  { value: "alg1", label: "Arbeitslos mit Arbeitslosengeld I" },
  { value: "nicht_erwerbstaetig", label: "Gerade nicht erwerbstätig" },
  { value: "weiss_nicht", label: "Weiß ich nicht", exclusive: true },
] as const;

const e1Erwerb = defineFact({
  key: "e1_erwerb",
  question: "Was macht die schwangere Person bzw. Mutter beruflich?",
  type: "multiple",
  answerOptions: [...erwerbOptions],
});

const e2Erwerb = defineFact({
  key: "e2_erwerb",
  question: "Was macht der andere Elternteil beruflich?",
  type: "multiple",
  answerOptions: [...erwerbOptions],
  askIf: not(is(familie, ["allein"])),
});

const versicherungOptions = [
  { value: "gesetzlich", label: "Gesetzlich" },
  { value: "privat", label: "Privat" },
  { value: "weiss_nicht", label: "Weiß ich nicht" },
] as const;

const e1Versicherung = defineFact({
  key: "e1_versicherung",
  question: "Wie ist die schwangere Person bzw. Mutter krankenversichert?",
  type: "single",
  answerOptions: [...versicherungOptions],
});

const e2Versicherung = defineFact({
  key: "e2_versicherung",
  question: "Wie ist der andere Elternteil krankenversichert?",
  type: "single",
  answerOptions: [...versicherungOptions],
  askIf: not(is(familie, ["allein"])),
});

const einkommen = defineFact({
  key: "einkommen",
  question: "Wie schätzen Sie das Einkommen Ihres Haushalts ein?",
  type: "single",
  answerOptions: [
    {
      value: "hoch",
      label: "Hoch (zu versteuerndes Einkommen über 175.000 €)",
    },
    { value: "reicht", label: "Es reicht" },
    { value: "knapp", label: "Es ist knapp oder reicht nicht" },
    { value: "keine_angabe", label: "Möchte ich nicht sagen" },
  ],
});

const buergergeld = defineFact({
  key: "buergergeld",
  question: "Beziehen Sie bereits Grundsicherungsgeld (früher Bürgergeld)?",
  type: "single",
  answerOptions: [
    { value: "ja", label: "Ja" },
    { value: "nein", label: "Nein" },
    { value: "weiss_nicht", label: "Weiß ich nicht" },
  ],
  askIf: is(einkommen, ["knapp"]),
});

const besonderheiten = defineFact({
  key: "besonderheiten",
  question: "Trifft etwas davon zu?",
  type: "multiple",
  answerOptions: [
    { value: "mehrlinge", label: "Zwillinge oder Mehrlinge" },
    // Only known after the birth
    { value: "fruehgeburt", label: "Frühgeburt", askIf: is(kindGeboren, ["ja"]) },
    { value: "behinderung", label: "Behinderung des Kindes" },
    { value: "chronische_erkrankung", label: "Chronische Erkrankung des Kindes" },
    { value: "keine", label: "Nichts davon", exclusive: true },
  ],
});

/** In this order; a question's askIf may only depend on the questions before it */
export const facts: Fact[] = [
  kindGeboren,
  bezugsdatum,
  familie,
  e1Erwerb,
  e2Erwerb,
  e1Versicherung,
  e2Versicherung,
  einkommen,
  buergergeld,
  besonderheiten,
];

/** Short names of the questions, by Fact.key */
export const shortLabels: Record<string, string> = {
  kind_geboren: "Kind schon geboren",
  bezugsdatum: "Geburtstermin",
  familie: "Familie",
  e1_erwerb: "Beruf Mutter",
  e2_erwerb: "Beruf anderer Elternteil",
  e1_versicherung: "Krankenversicherung Mutter",
  e2_versicherung: "Krankenversicherung anderer Elternteil",
  einkommen: "Einkommen",
  buergergeld: "Grundsicherungsgeld",
  besonderheiten: "Besonderheiten",
};

//
// Rules
//
function defineRules<Key extends string>(
  definitions: Record<Key, Omit<Rule, "key">>,
): Record<Key, Rule> {
  return Object.fromEntries(
    Object.entries<Omit<Rule, "key">>(definitions).map(([key, rule]) => [key, { key, ...rule }]),
  ) as Record<Key, Rule>;
}

const mutterschutzErwerb = is(e1Erwerb, [
  "angestellt",
  "minijob",
  "ausbildung",
  "studium",
  "beamtet",
]);
const mutterschaftsgeldErwerb = is(e1Erwerb, ["angestellt", "minijob", "ausbildung", "alg1"]);
const e1Privat = is(e1Versicherung, ["privat"]);
const e2Privat = is(e2Versicherung, ["privat"]);
const e1Gesetzlich = is(e1Versicherung, ["gesetzlich"]);
const e2Gesetzlich = is(e2Versicherung, ["gesetzlich"]);

export const rules = defineRules({
  MUTTERSCHUTZ: {
    description: "Mutterschutz gilt für die Mutter",
    relevantFor: "Mütter in Anstellung, Minijob, Ausbildung, Studium oder Beamtenverhältnis",
    condition: mutterschutzErwerb,
  },
  BESCHAEFTIGUNGSVERBOT: {
    description:
      "Mutter ist beschäftigt: Lohn oder Bezüge laufen bei einem Beschäftigungsverbot weiter",
    relevantFor: "Mütter in Anstellung, Minijob, Ausbildung oder Beamtenverhältnis",
    // Unlike MUTTERSCHUTZ not for students and pupils: they have no employer
    condition: is(e1Erwerb, ["angestellt", "minijob", "ausbildung", "beamtet"]),
  },
  MUTTERSCHUTZ_VERLAENGERT: {
    description: "Mutterschutz gilt und Mehrlinge, Frühgeburt oder Behinderung",
    relevantFor: "Mütter im Mutterschutz bei Mehrlingen, Frühgeburt oder Behinderung des Kindes",
    condition: all(
      mutterschutzErwerb,
      is(besonderheiten, ["mehrlinge", "fruehgeburt", "behinderung"]),
    ),
  },
  MUTTERSCHAFTSGELD: {
    description: "Mutter hat Anspruch auf Mutterschaftsgeld",
    relevantFor:
      "Mütter in Anstellung, Minijob oder Ausbildung, mit Arbeitslosengeld I oder als Selbstständige mit Anspruch auf Krankengeld",
    // Self-employed only: not with a private insurance, with a statutory one only if it includes
    // Krankengeld, which is not asked
    condition: any(mutterschaftsgeldErwerb, all(is(e1Erwerb, ["selbststaendig"]), not(e1Privat))),
    certainIf: mutterschaftsgeldErwerb,
  },
  MUTTERSCHAFTSGELD_KRANKENKASSE: {
    description:
      "Mutterschaftsgeld über die gesetzliche Krankenkasse (die Mutter selbst ist nicht privat versichert)",
    relevantFor: "Mütter, die Mutterschaftsgeld von der gesetzlichen Krankenkasse bekommen",
    // The mother herself must not be privately insured
    condition: all(any(mutterschaftsgeldErwerb, is(e1Erwerb, ["selbststaendig"])), not(e1Privat)),
    certainIf: mutterschaftsgeldErwerb,
  },
  STEUERKLASSE: {
    description: "Verheiratet und mindestens ein Elternteil lohnsteuerpflichtig",
    relevantFor:
      "verheiratete Eltern, wenn mindestens ein Elternteil angestellt, verbeamtet oder in Ausbildung ist",
    condition: all(
      is(familie, ["verheiratet", "zwei_muetter"]),
      any(
        is(e1Erwerb, ["angestellt", "ausbildung", "beamtet"]),
        is(e2Erwerb, ["angestellt", "ausbildung", "beamtet"]),
      ),
    ),
  },
  ELTERNZEIT: {
    description: "Mindestens ein Elternteil hat Anspruch auf Elternzeit",
    relevantFor: "Eltern in Anstellung, Minijob, Ausbildung oder Beamtenverhältnis",
    condition: any(
      is(e1Erwerb, ["angestellt", "minijob", "ausbildung", "beamtet"]),
      is(e2Erwerb, ["angestellt", "minijob", "ausbildung", "beamtet"]),
    ),
  },
  NICHT_VERHEIRATET: {
    description: "Eltern sind nicht miteinander verheiratet (Mann und Frau)",
    relevantFor: "Eltern, die nicht miteinander verheiratet sind",
    condition: is(familie, ["paar", "getrennt", "allein"]),
  },
  ZWEI_MUETTER: {
    description: "Zwei Mütter",
    relevantFor: "zwei Mütter",
    condition: is(familie, ["zwei_muetter"]),
  },
  GETRENNT_ODER_ALLEIN: {
    description: "Getrennt erziehend oder alleinerziehend",
    relevantFor: "getrennte oder alleinerziehende Eltern",
    condition: is(familie, ["getrennt", "allein"]),
  },
  GEMEINSAM_ERZIEHEND: {
    description: "Eltern erziehen gemeinsam in einem Haushalt",
    relevantFor: "Eltern, die ihr Kind gemeinsam erziehen",
    condition: is(familie, ["verheiratet", "paar", "zwei_muetter"]),
  },
  // Versicherung des Babys: both GKV -> Familienversicherung; both PKV -> PKV only; one each:
  // Familienversicherung possible, unless married and the PKV parent earns more than the
  // Jahresarbeitsentgeltgrenze (JAEG, 2026: 6.450 € a month) and more than the GKV parent. That is
  // not asked, but explained on the detail page. These three hide no step: they decide which
  // deadlines step 25 (Kind krankenversichern) shows.
  FAMILIENVERSICHERUNG_EINKOMMENSABHAENGIG: {
    description:
      "Verheiratet, ein Elternteil gesetzlich und einer privat versichert: Familienversicherung nur, wenn der privat versicherte Elternteil nicht über der JAEG und mehr als der andere verdient",
    condition: all(
      is(familie, ["verheiratet"]),
      any(e1Privat, e2Privat),
      any(e1Gesetzlich, e2Gesetzlich),
    ),
  },
  PRIVAT_VERSICHERT: {
    description: "Mindestens ein Elternteil privat versichert: PKV für das Baby möglich oder nötig",
    condition: any(e1Privat, e2Privat),
  },
  GKV_MOEGLICH: {
    description:
      "Baby kann in die GKV (familienversichert oder freiwillig): nicht beide Eltern privat versichert",
    condition: any(e1Gesetzlich, e2Gesetzlich),
  },
  EINKOMMEN_GERING: {
    description: "Einkommen knapp oder reicht nicht",
    relevantFor: "Familien mit wenig Einkommen",
    condition: is(einkommen, ["knapp"]),
  },
  BILDUNG_UND_TEILHABE: {
    description: "Einkommen knapp oder Bezug von Grundsicherungsgeld",
    relevantFor:
      "Familien, die zum Beispiel Grundsicherungsgeld, Kinderzuschlag oder Wohngeld bekommen",
    // Needs another benefit (§ 28 SGB II, § 6b BKGG). Only asked for Grundsicherungsgeld
    condition: any(is(einkommen, ["knapp"]), is(buergergeld, ["ja"])),
    certainIf: is(buergergeld, ["ja"]),
  },
  BUERGERGELD_BEZUG: {
    description: "Bezieht bereits Grundsicherungsgeld",
    relevantFor: "Familien, die Grundsicherungsgeld beziehen",
    condition: is(buergergeld, ["ja"]),
  },
  BUERGERGELD_PRUEFEN: {
    description: "Einkommen knapp, noch kein Grundsicherungsgeld",
    relevantFor: "Familien mit wenig Einkommen, die noch kein Grundsicherungsgeld beziehen",
    condition: all(is(einkommen, ["knapp"]), not(is(buergergeld, ["ja"]))),
  },
  ELTERNGELD: {
    description: "Einkommen unter der Elterngeld-Grenze",
    relevantFor: "Familien mit einem zu versteuernden Einkommen bis 175.000 €",
    condition: not(is(einkommen, ["hoch"])),
  },
  BEHINDERUNG: {
    description: "Behinderung oder chronische Erkrankung des Kindes",
    relevantFor: "Familien, deren Kind eine Behinderung oder chronische Erkrankung hat",
    condition: is(besonderheiten, ["behinderung", "chronische_erkrankung"]),
  },
});

//
// Checklist steps. Whether the child is born (kind_geboren) only places the user in time: it hides
// no step, but moves those marked beforeBirth into the past. How deadline and recommendation are
// computed: see ./deadline.ts.
//
export const tasks: Task[] = [
  {
    id: 1,
    title: "Frauenärztliche Praxis suchen",
    phase: "schwangerschaft",
    beforeBirth: true,
    where: "Frauenärztliche Praxis",
    recommendation: "so früh wie möglich",
    content: "frauenaerztliche-praxis-suchen",
  },
  {
    id: 2,
    title: "Hebamme suchen",
    phase: "schwangerschaft",
    beforeBirth: true,
    where: "Hebammenverband / vor Ort",
    recommendation: "so früh wie möglich, regional knapp",
    content: "hebamme-suchen",
  },
  {
    id: 3,
    title: "Schwangerschaft und ET dem Arbeitgeber, der Schule oder der Hochschule mitteilen",
    phase: "schwangerschaft",
    rule: rules.MUTTERSCHUTZ,
    beforeBirth: true,
    where: "Arbeitgeber, Schule oder Hochschule",
    recommendation: "so früh wie möglich",
    content: "schwangerschaft-und-errechneten-entbindungs-termin-ihrem-arbeitgeber-mitteilen",
  },
  {
    id: 4,
    title: "Bei Beschäftigungsverbot: Attest beim Arbeitgeber vorlegen",
    phase: "schwangerschaft",
    rule: rules.BESCHAEFTIGUNGSVERBOT,
    beforeBirth: true,
    where: "Arbeitgeber",
    recommendation: "so schnell wie möglich",
    content: "mutterschutzlohn",
  },
  {
    id: 5,
    title: "Geburtsvorbereitungskurs buchen",
    phase: "schwangerschaft",
    beforeBirth: true,
    where: "Anbieter vor Ort",
    recommendation: "während der Schwangerschaft",
    content: "geburtsvorbereitungskurse-besuchen",
  },
  {
    id: 6,
    title: "Geburtseinrichtung wählen und anmelden",
    phase: "schwangerschaft",
    beforeBirth: true,
    where: "Klinik / Geburtshaus / Hausgeburt",
    recommendation: "früh, Plätze begrenzt",
    content: "geburtseinrichtung-suchen-und-anmeldung-der-geburt",
  },
  {
    id: 7,
    title: "Kinderärztliche Praxis suchen",
    phase: "schwangerschaft",
    where: "Kinderarztpraxis",
    recommendation: "während der Schwangerschaft (ab U3 nötig)",
    content: "kinderaerztliche-praxis-suchen",
  },
  {
    id: 8,
    title: "Bundesstiftung Mutter und Kind beantragen",
    phase: "schwangerschaft",
    rule: rules.EINKOMMEN_GERING,
    beforeBirth: true,
    where: "Schwangerschaftsberatungsstelle",
    deadline: "bis zur Geburt",
    content: "bundesstiftung-mutter-und-kind-beantragen",
  },
  {
    id: 9,
    title: "Jobcenter: Mehrbedarf und Schwangerschaftskleidung beantragen",
    phase: "schwangerschaft",
    rule: rules.BUERGERGELD_BEZUG,
    beforeBirth: true,
    where: "Jobcenter",
    deadline: "ab 28 Wochen vor ET",
    content: "leistungen-im-jobcenter",
  },
  {
    id: 10,
    title: "Jobcenter: Babyerstausstattung beantragen",
    phase: "schwangerschaft",
    rule: rules.EINKOMMEN_GERING,
    beforeBirth: true,
    where: "Jobcenter",
    deadline: "ab 13 Wochen vor ET",
    recommendation: "bis 8 Wochen vor ET",
    content: "leistungen-im-jobcenter",
  },
  {
    id: 11,
    title: "Steuerklasse prüfen und ggf. wechseln",
    phase: "schwangerschaft",
    rule: rules.STEUERKLASSE,
    beforeBirth: true,
    where: "Finanzamt",
    recommendation: "früh, wirkt nur vor dem Elterngeld-Bemessungszeitraum",
    content: "steuerklasse-pruefen",
  },
  {
    id: 12,
    title: "Elterngeld und Elternzeit gemeinsam planen",
    phase: "schwangerschaft",
    where: "Elterngeldrechner",
    recommendation: "am besten vor der Geburt; spätestens vor der Elternzeit-Anmeldung",
    content: "elterngeld-planen",
  },
  {
    id: 13,
    title: "Elternzeit beim Arbeitgeber anmelden",
    phase: "schwangerschaft",
    rule: rules.ELTERNZEIT,
    where: "Arbeitgeber",
    deadline: "spätestens 7 Wochen vor Beginn (13 Wochen für Zeit nach 3. Geburtstag)",
    content: "elternzeit-beantragen",
  },
  {
    id: 14,
    title: "Vaterschaft anerkennen lassen",
    phase: "schwangerschaft",
    rule: rules.NICHT_VERHEIRATET,
    where: "Jugendamt / Standesamt / Amtsgericht / Notariat",
    recommendation: "vor der Geburt empfohlen, Termin früh vereinbaren",
    content: "vaterschaftsanerkennung",
  },
  {
    id: 15,
    title: "Gemeinsame Sorgeerklärung abgeben",
    phase: "schwangerschaft",
    rule: rules.NICHT_VERHEIRATET,
    where: "Jugendamt / Notariat",
    recommendation: "vor der Geburt empfohlen",
    content: "sorgerechtserklaerung",
  },
  {
    id: 16,
    title: "Kita-Bedarf und Startdatum festlegen",
    phase: "schwangerschaft",
    recommendation: "aus der Elternzeit-Planung",
    content: "kita-bedarf-festlegen",
  },
  {
    id: 17,
    title: "Kita oder Tagespflege suchen und vormerken",
    phase: "schwangerschaft",
    where: "Jugendamt / Anbieter vor Ort",
    recommendation: "während der Schwangerschaft (Wartelisten)",
    content: "kitaplatz-oder-tagespflegeperson-suchen",
  },
  {
    id: 18,
    title: "Zeugnis über den mutmaßlichen Entbindungstag holen",
    phase: "schwangerschaft",
    rule: rules.MUTTERSCHAFTSGELD,
    beforeBirth: true,
    where: "Frauenarzt / Hebamme",
    deadline: "ab 7 Wochen vor ET",
    content: "zeugnis-ueber-entbindungstag-holen",
  },
  {
    id: 19,
    title: "Mutterschaftsgeld beantragen",
    phase: "schwangerschaft",
    rule: rules.MUTTERSCHAFTSGELD,
    where: "Krankenkasse oder Bundesamt für Soziale Sicherung",
    recommendation: "7 bis 6 Wochen vor ET",
    content: "mutterschaftsgeld-beantragen",
  },
  {
    id: 20,
    title: "Mutterschutzfrist beginnt",
    phase: "schwangerschaft",
    rule: rules.MUTTERSCHUTZ,
    beforeBirth: true,
    where: "Arbeitgeber, Schule oder Hochschule",
    deadline: "ab 6 Wochen vor ET",
    content: "mutterschutzfrist",
  },
  // {
  //   id: 21,
  //   title: "Mutterschutz nach Fehlgeburt (gestaffelt)",
  //   phase: "schwangerschaft",
  //   where: "Arbeitgeber (MuSchG)",
  //   recommendation: "freiwillig, Dauer nach SSW",
  // },
  // Mutterschutz after a miscarriage is nothing to plan, so not part of the checklist for now
  {
    id: 22,
    title: "Verlängerten Mutterschutz klären (12 Wochen)",
    phase: "geburt",
    rule: rules.MUTTERSCHUTZ_VERLAENGERT,
    where: "Arbeitgeber, Schule oder Hochschule",
    // § 3 MuSchG: longer without an application after a Frühgeburt or for Mehrlinge. The diagnosis
    // has to be in time, the application may still be possible afterwards
    deadline: {
      text: "Diagnose {bis 8 Wochen nach der Geburt}, Antrag nötig",
      onlyIf: all(
        is(besonderheiten, ["behinderung"]),
        not(is(besonderheiten, ["mehrlinge", "fruehgeburt"])),
      ),
      forWhom: "bei Behinderung des Kindes",
      neverExpires: true,
    },
    content: "verlaengerten-mutterschutz-klaeren",
  },
  {
    id: 23,
    title: "Geburt beim Standesamt anzeigen und Namen mitteilen",
    phase: "geburt",
    where: "Standesamt des Geburtsorts",
    deadline: "bis 1 Woche nach der Geburt",
    content: "anmeldung-standesamt",
  },
  {
    id: 24,
    title: "Geburtsurkunde an die Krankenkasse schicken",
    phase: "geburt",
    rule: rules.MUTTERSCHAFTSGELD_KRANKENKASSE,
    where: "Krankenkasse",
    recommendation: "direkt nach Erhalt",
    content: "geburtsurkunde-an-krankenkasse-schicken",
  },
  {
    id: 25,
    title: "Kind krankenversichern",
    phase: "geburt",
    where: "Krankenkasse",
    // § 198 VVG, § 9 SGB V
    deadline: {
      intro: "Die Frist hängt davon ab, wie Sie Ihr Kind versichern:",
      options: [
        {
          name: "Familienversicherung",
          text: "keine feste Frist, bald anmelden",
          onlyIf: rules.GKV_MOEGLICH.condition,
        },
        {
          name: "Private Versicherung",
          text: "bis 2 Monate nach der Geburt",
          onlyIf: rules.PRIVAT_VERSICHERT.condition,
        },
        {
          name: "Freiwillige gesetzliche Versicherung, falls die Familienversicherung wegen Ihres Einkommens nicht möglich ist",
          text: "bis 3 Monate nach der Geburt",
          onlyIf: rules.FAMILIENVERSICHERUNG_EINKOMMENSABHAENGIG.condition,
        },
      ],
    },
    recommendation: "vor der Geburt klären, wie Ihr Kind versichert wird",
    recommendationWithoutDeadline: "bald anmelden (Familienversicherung)",
    content: "anmeldung-bei-der-krankenkasse",
  },
  {
    id: 26,
    title: "Steuer-ID des Kindes abwarten",
    phase: "geburt",
    where: "Bundeszentralamt für Steuern",
    deadline: "kommt automatisch, danach Schreiben der Familienkasse",
    content: "steuerliche-identifikationsnummer",
  },
  {
    id: 27,
    title: "Kindergeld beantragen",
    phase: "geburt",
    where: "Familienkasse",
    deadline: "bis 6 Monate nach der Geburt",
    content: "kindergeld-beantragen",
  },
  {
    id: 28,
    title: "Stiefkindadoption einleiten",
    phase: "geburt",
    rule: rules.ZWEI_MUETTER,
    where: "Familiengericht / Jugendamt",
    recommendation: "nach der Geburt beim Familiengericht",
    content: "stiefkindadoption-einleiten",
  },
  {
    id: 29,
    title: "Lohnsteuerklasse II beantragen",
    phase: "geburt",
    rule: rules.GETRENNT_ODER_ALLEIN,
    where: "Finanzamt",
    recommendation: "ab der Geburt",
    content: "lohnsteuerklasse-ii",
  },
  {
    id: 30,
    title: "Unterhalt und Umgang klären",
    phase: "geburt",
    rule: rules.GETRENNT_ODER_ALLEIN,
    where: "Jugendamt",
    recommendation: "bei Bedarf, ab der Geburt",
    content: "unterhaltszahlungen-klaeren-unterhaltsvorschuss-beantragen",
  },
  {
    id: 31,
    title: "Unterhaltsvorschuss beantragen",
    phase: "geburt",
    rule: rules.GETRENNT_ODER_ALLEIN,
    where: "Jugendamt",
    deadline: "rückwirkend max. 1 Monat",
    content: "unterhaltszahlungen-klaeren-unterhaltsvorschuss-beantragen",
  },
  {
    id: 32,
    title: "Kinderzuschlag prüfen (KiZ-Lotse)",
    phase: "geburt",
    rule: rules.EINKOMMEN_GERING,
    where: "Familienkasse (online)",
    recommendation: "ab der Geburt",
    content: "kinderzuschlag-beantragen",
  },
  {
    id: 33,
    title: "Kinderzuschlag beantragen",
    phase: "geburt",
    rule: rules.EINKOMMEN_GERING,
    where: "Familienkasse",
    recommendation: "ab der Geburt, früh stellen",
    content: "kinderzuschlag-beantragen",
  },
  {
    id: 34,
    title: "Elterngeld beantragen",
    phase: "erstes-jahr",
    rule: rules.ELTERNGELD,
    where: "Elterngeldstelle / ElterngeldDigital",
    deadline: "bis 3 Monate nach der Geburt",
    content: "elterngeld-beantragen",
  },
  {
    id: 35,
    title: "Elterngeld-Zuschläge im Antrag angeben",
    phase: "erstes-jahr",
    rule: rules.ELTERNGELD,
    where: "Elterngeldstelle",
    deadline: "bis 3 Monate nach der Geburt",
    recommendation: "mit dem Elterngeldantrag",
    content: "elterngeld-zuschlaege-angeben",
  },
  {
    id: 36,
    title: "Rückbildungskurs anmelden",
    phase: "erstes-jahr",
    where: "Hebammenpraxis",
    recommendation: "ab 8 Wochen nach der Geburt",
    content: "rueckbildungskurs-anmelden",
  },
  {
    id: 37,
    title: "Kindererziehungszeiten zuordnen (Rente)",
    phase: "erstes-jahr",
    rule: rules.GEMEINSAM_ERZIEHEND,
    where: "Deutsche Rentenversicherung",
    deadline: "Erklärung max. 2 Monate rückwirkend",
    content: "kindererziehungszeiten-sinnvoll-aufteilen",
  },
  {
    id: 38,
    title: "Stillen dem Arbeitgeber, der Schule oder der Hochschule mitteilen",
    phase: "erstes-jahr",
    rule: rules.MUTTERSCHUTZ,
    where: "Arbeitgeber, Schule oder Hochschule",
    recommendation: "vor der Rückkehr",
    content: "stillen-dem-arbeitgeber-mitteilen",
  },
  {
    id: 39,
    title: "Für Kita oder Tagespflege bewerben und Vertrag schließen",
    phase: "erstes-jahr",
    where: "Kita / Träger / Kita-Gutschein",
    recommendation: "Monate vor dem Start, lokal sehr unterschiedlich",
    content: "fuer-kitaplatz-oder-bei-einer-tagespflegeeinrichtungbewerben",
  },
  {
    id: 40,
    title: "Wohngeld beantragen",
    phase: "durchgehend",
    rule: rules.BUERGERGELD_PRUEFEN,
    where: "Wohngeldstelle / Bürgeramt",
    recommendation: "bei Bedarf, gilt ab Antragsmonat",
    content: "wohngeld-beantragen",
  },
  {
    id: 41,
    title: "Grundsicherung beantragen",
    phase: "durchgehend",
    rule: rules.BUERGERGELD_PRUEFEN,
    where: "Jobcenter",
    recommendation: "bei Bedarf",
    content: "buergergeld-beantragen",
  },
  {
    id: 42,
    title: "U-Untersuchungen wahrnehmen und Termine vereinbaren",
    phase: "durchgehend",
    where: "Kinderarztpraxis",
    recommendation: "U3 in der 4.–5. Lebenswoche, U4–U9 bis 6 Jahre",
    content: "u-untersuchungen-durchfuehren",
  },
  {
    id: 43,
    title: "Frühe Hilfen nutzen",
    phase: "durchgehend",
    where: "Beratungsstellen Frühe Hilfen",
    recommendation: "ab Schwangerschaft bis 3. Geburtstag",
    content: "beratungsangebote-fruehe-hilfen-fuer-schwangere-und-eltern-mit-kindern-bis-3-jahre",
  },
  {
    id: 44,
    title: "Haushaltshilfe oder Mutter-Vater-Kind-Kur beantragen",
    phase: "durchgehend",
    where: "Krankenkasse / Jugendamt",
    deadline: "vor Beginn der Hilfe",
    content: "haushaltshilfe-mutter-vater-kind-kur",
  },
  {
    id: 45,
    title: "Pflegegrad, Frühförderung oder Eingliederungshilfe beantragen",
    phase: "durchgehend",
    rule: rules.BEHINDERUNG,
    where: "Pflegekasse / Eingliederungshilfe",
    recommendation: "sobald absehbar",
    content: "pflegegrad-fruehfoerderung-eingliederungshilfe-beantragen",
  },
  {
    id: 46,
    title: "Landesleistungen prüfen",
    phase: "durchgehend",
    where: "Land",
    recommendation: "je Land",
    content: "landesleistungen-pruefen",
  },
  {
    id: 47,
    title: "Kita-Gebühren klären bzw. Befreiung beantragen",
    phase: "kleinkind",
    where: "Kommune",
    recommendation: "mit dem Kita-Vertrag",
    content: "kita-gebuehren-klaeren",
  },
  {
    id: 48,
    title: "Bildung und Teilhabe beantragen",
    phase: "kleinkind",
    rule: rules.BILDUNG_UND_TEILHABE,
    where: "Kommune / Jobcenter",
    recommendation: "mit dem Kita-Start",
    content: "bildung-und-teilhabe-beantragen",
  },
];
