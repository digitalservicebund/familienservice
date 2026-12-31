import { describe, expect, it } from "vitest";

import {
  type Answers,
  evaluate,
  getRelevantTasks,
  isAsked,
  isPast,
  mayNotApply,
  unknownFacts,
} from "./engine";
import { facts, rules, tasks } from "./data";

const RULES = ["ELTERNGELD", "ELTERNZEIT", "MUTTERSCHUTZ", "MUTTERSCHAFTSGELD"] as const;

function status(answers: Answers) {
  return Object.fromEntries(RULES.map((key) => [key, evaluate(rules[key].condition, answers)]));
}

function taskIds(answers: Answers): number[] {
  return getRelevantTasks(answers).map((task) => task.id);
}

const fact = (key: string) => facts.find((other) => other.key === key)!;

const marriedEmployees: Answers = {
  kind_geboren: ["nein"],
  bezugsdatum: ["2027-03-01"],
  familie: ["verheiratet"],
  e1_erwerb: ["angestellt"],
  e2_erwerb: ["angestellt"],
  e1_versicherung: ["gesetzlich"],
  e2_versicherung: ["gesetzlich"],
  einkommen: ["reicht"],
  besonderheiten: ["keine"],
};
const singleSelfEmployed: Answers = {
  familie: ["allein"],
  e1_erwerb: ["selbststaendig"],
  e1_versicherung: ["privat"],
  einkommen: ["knapp"],
  buergergeld: ["nein"],
  besonderheiten: ["keine"],
};

describe("evaluate", () => {
  it("all, any, not", () => {
    const married = { familie: ["verheiratet"] };

    // all: one part unmet is enough
    expect(evaluate(rules.STEUERKLASSE.condition, { familie: ["paar"] })).toBe("unmet");
    expect(evaluate(rules.STEUERKLASSE.condition, married)).toBe("open");
    // any: one part met is enough
    expect(evaluate(rules.STEUERKLASSE.condition, { ...married, e2_erwerb: ["beamtet"] })).toBe(
      "met",
    );
    expect(
      evaluate(rules.STEUERKLASSE.condition, {
        ...married,
        e1_erwerb: ["studium"],
        e2_erwerb: ["selbststaendig"],
      }),
    ).toBe("unmet");
    // not
    expect(evaluate(rules.PRIVAT_VERSICHERT.condition, { e1_versicherung: ["gesetzlich"] })).toBe(
      "open",
    );
    expect(evaluate(rules.PRIVAT_VERSICHERT.condition, { e2_versicherung: ["privat"] })).toBe(
      "met",
    );
    expect(evaluate(rules.FAMILIENVERSICHERUNG_EINKOMMENSABHAENGIG.condition, {})).toBe("open");
  });

  it("counts one matching answer of a multiple choice", () => {
    expect(evaluate(rules.MUTTERSCHUTZ.condition, { e1_erwerb: ["selbststaendig"] })).toBe("unmet");
    expect(
      evaluate(rules.MUTTERSCHUTZ.condition, { e1_erwerb: ["selbststaendig", "minijob"] }),
    ).toBe("met");
  });

  it("takes a skipped question as answered with nothing chosen", () => {
    // The other parent's work is not asked for single parents
    expect(
      evaluate(rules.ELTERNZEIT.condition, { familie: ["allein"], e1_erwerb: ["studium"] }),
    ).toBe("unmet");
    expect(
      evaluate(rules.ELTERNZEIT.condition, { familie: ["paar"], e1_erwerb: ["studium"] }),
    ).toBe("open");
  });
});

describe("insurance per parent", () => {
  const employed = { e1_erwerb: ["angestellt"] };
  const krankenkasse = (answers: Answers) =>
    evaluate(rules.MUTTERSCHAFTSGELD_KRANKENKASSE.condition, answers);

  it("Mutterschaftsgeld from the Krankenkasse only if the mother is not privately insured", () => {
    expect(krankenkasse({ ...employed, e1_versicherung: ["gesetzlich"] })).toBe("met");
    // The other parent's insurance doesn't matter
    expect(
      krankenkasse({ ...employed, e1_versicherung: ["gesetzlich"], e2_versicherung: ["privat"] }),
    ).toBe("met");
    expect(krankenkasse({ ...employed, e1_versicherung: ["privat"] })).toBe("unmet");
  });

  // Rechtliche Folge für das Baby, by insurance and marital status; the income is not asked
  it.each([
    [
      "both GKV",
      {
        familie: ["verheiratet"],
        e1_versicherung: ["gesetzlich"],
        e2_versicherung: ["gesetzlich"],
      },
      ["GKV_MOEGLICH"],
      ["PRIVAT_VERSICHERT", "FAMILIENVERSICHERUNG_EINKOMMENSABHAENGIG"],
    ],
    [
      "both PKV",
      { familie: ["verheiratet"], e1_versicherung: ["privat"], e2_versicherung: ["privat"] },
      ["PRIVAT_VERSICHERT"],
      ["GKV_MOEGLICH", "FAMILIENVERSICHERUNG_EINKOMMENSABHAENGIG"],
    ],
    [
      "one each, not married",
      { familie: ["paar"], e1_versicherung: ["gesetzlich"], e2_versicherung: ["privat"] },
      ["PRIVAT_VERSICHERT", "GKV_MOEGLICH"],
      ["FAMILIENVERSICHERUNG_EINKOMMENSABHAENGIG"],
    ],
    [
      "one each, married",
      { familie: ["verheiratet"], e1_versicherung: ["privat"], e2_versicherung: ["gesetzlich"] },
      ["PRIVAT_VERSICHERT", "GKV_MOEGLICH", "FAMILIENVERSICHERUNG_EINKOMMENSABHAENGIG"],
      [] as string[],
    ],
    [
      "single parent, GKV",
      { familie: ["allein"], e1_versicherung: ["gesetzlich"] },
      ["GKV_MOEGLICH"],
      ["PRIVAT_VERSICHERT", "FAMILIENVERSICHERUNG_EINKOMMENSABHAENGIG"],
    ],
    [
      "single parent, PKV",
      { familie: ["allein"], e1_versicherung: ["privat"] },
      ["PRIVAT_VERSICHERT"],
      ["GKV_MOEGLICH", "FAMILIENVERSICHERUNG_EINKOMMENSABHAENGIG"],
    ],
  ])("baby's insurance: %s", (_, answers, met, unmet) => {
    const status = (key: string) => evaluate(rules[key as keyof typeof rules].condition, answers);
    for (const key of met) expect(status(key), key).toBe("met");
    for (const key of unmet) expect(status(key), key).toBe("unmet");
  });

  it("asks everyone to insure the child", () => {
    const cases: Answers[] = [{}, { familie: ["allein"], e1_versicherung: ["privat"] }];
    for (const answers of cases) {
      expect(taskIds(answers)).toContain(25);
    }
  });
});

describe("isAsked", () => {
  it("skips questions by the answers before them", () => {
    expect(isAsked(fact("e2_erwerb"), {})).toBe(true);
    expect(isAsked(fact("e2_erwerb"), { familie: ["getrennt"] })).toBe(true);
    expect(isAsked(fact("e2_erwerb"), { familie: ["allein"] })).toBe(false);
    expect(isAsked(fact("e2_versicherung"), { familie: ["allein"] })).toBe(false);

    expect(isAsked(fact("buergergeld"), { einkommen: ["knapp"] })).toBe(true);
    expect(isAsked(fact("buergergeld"), { einkommen: ["keine_angabe"] })).toBe(true);
    expect(isAsked(fact("buergergeld"), { einkommen: ["reicht"] })).toBe(false);

    expect(isAsked(fact("besonderheiten"), { kind_geboren: ["nein"] })).toBe(true);
  });

  it("offers Frühgeburt only after the birth, everything else before it too", () => {
    const offered = (answers: Answers) =>
      fact("besonderheiten")
        .answerOptions.filter((option) => isAsked(option, answers))
        .map(({ value }) => value);
    const beforeBirth = ["mehrlinge", "behinderung", "chronische_erkrankung", "keine"];

    expect(offered({ kind_geboren: ["nein"] })).toEqual(beforeBirth);
    expect(offered({ kind_geboren: ["ja"] })).toEqual(
      expect.arrayContaining([...beforeBirth, "fruehgeburt"]),
    );
  });
});

describe("isPast", () => {
  const task = (id: number) => tasks.find((other) => other.id === id)!;

  it("puts the steps before the birth into the past once the child is born", () => {
    const born = { kind_geboren: ["ja"] };

    expect(isPast(task(2), born)).toBe(true);
    expect(isPast(task(18), born)).toBe(true);
    // Still to do after the birth
    expect(isPast(task(14), born)).toBe(false);
    expect(isPast(task(23), born)).toBe(false);
  });

  it("keeps everything ahead before the birth or without an answer", () => {
    expect(isPast(task(2), { kind_geboren: ["nein"] })).toBe(false);
    expect(isPast(task(2), {})).toBe(false);
  });

  it("is only a place in time: hides no step", () => {
    expect(getRelevantTasks({ kind_geboren: ["ja"] })).toEqual(tasks);
  });
});

describe("unknownFacts", () => {
  const unknown = (id: number, answers: Answers) =>
    unknownFacts(
      tasks.find((other) => other.id === id)!,
      answers,
    ).map(({ key }) => key);

  it("names the questions because of whose answers a step may not apply", () => {
    expect(unknown(31, { familie: ["keine_angabe"] })).toEqual(["familie"]);
    expect(
      unknown(11, {
        familie: ["keine_angabe"],
        e1_erwerb: ["weiss_nicht"],
        e2_erwerb: ["studium"],
        einkommen: ["keine_angabe"],
      }),
    ).toEqual(["familie", "e1_erwerb"]);
  });

  it("has none if the step applies for sure, or the question is only not answered yet", () => {
    // Elternzeit: one parent is enough
    expect(unknown(13, { e1_erwerb: ["weiss_nicht"], e2_erwerb: ["angestellt"] })).toEqual([]);
    expect(unknown(13, {})).toEqual([]);
    // No rule
    expect(unknown(1, { familie: ["keine_angabe"] })).toEqual([]);
  });

  it("can say for every step with a rule for whom it is relevant", () => {
    for (const { id, rule } of tasks) {
      if (rule) expect(rule.relevantFor, String(id)).toBeTruthy();
    }
  });
});

describe("mayNotApply", () => {
  /** Per step: hidden, shown as "Trifft vielleicht zu" (maybe) or for sure */
  const shown = (answers: Answers, ids = [18, 19, 24]) =>
    ids.map((id) => {
      if (!taskIds(answers).includes(id)) return "hidden";
      return mayNotApply(
        tasks.find((task) => task.id === id)!,
        answers,
      )
        ? "maybe"
        : "sure";
    });
  const mother = (e1_erwerb: string[], versicherung: string) => ({
    e1_erwerb,
    e1_versicherung: [versicherung],
  });

  it("Mutterschaftsgeld for mothers who are only self-employed depends on the insurance", () => {
    expect(shown(mother(["selbststaendig"], "privat"))).toEqual(["hidden", "hidden", "hidden"]);
    expect(shown(mother(["selbststaendig"], "gesetzlich"))).toEqual(["maybe", "maybe", "maybe"]);
    expect(shown(mother(["selbststaendig"], "weiss_nicht"))).toEqual(["maybe", "maybe", "maybe"]);
  });

  it("Mutterschaftsgeld for sure if the mother is also employed", () => {
    expect(shown(mother(["selbststaendig", "minijob"], "gesetzlich"))).toEqual([
      "sure",
      "sure",
      "sure",
    ]);
    // From the Bundesamt für Soziale Sicherung: nothing to send to the Krankenkasse
    expect(shown(mother(["selbststaendig", "minijob"], "privat"))).toEqual([
      "sure",
      "sure",
      "hidden",
    ]);
  });

  it("Bildung und Teilhabe for sure only with Grundsicherungsgeld", () => {
    const [knapp, unknown] = [{ einkommen: ["knapp"] }, { einkommen: ["keine_angabe"] }];
    const but = (answers: Answers) => shown(answers, [48])[0];

    expect(but({ ...knapp, buergergeld: ["ja"] })).toBe("sure");
    expect(but({ ...unknown, buergergeld: ["ja"] })).toBe("sure");
    expect(but({ ...knapp, buergergeld: ["nein"] })).toBe("maybe");
    expect(but({ ...knapp, buergergeld: ["weiss_nicht"] })).toBe("maybe");
    expect(but({ ...unknown, buergergeld: ["nein"] })).toBe("maybe");
    expect(but({ einkommen: ["reicht"] })).toBe("hidden");
  });

  it("is only said once the question is answered", () => {
    expect(shown({})).toEqual(["sure", "sure", "sure"]);
  });
});

describe("Besonderheiten", () => {
  it("count before and after the birth", () => {
    const twins = { e1_erwerb: ["angestellt"], besonderheiten: ["mehrlinge"] };

    expect(evaluate(rules.MUTTERSCHUTZ_VERLAENGERT.condition, twins)).toBe("met");
    expect(
      evaluate(rules.MUTTERSCHUTZ_VERLAENGERT.condition, { ...twins, kind_geboren: ["ja"] }),
    ).toBe("met");
    expect(
      evaluate(rules.MUTTERSCHUTZ_VERLAENGERT.condition, { ...twins, kind_geboren: ["nein"] }),
    ).toBe("met");
  });
});

describe("disability and chronic illness of the child", () => {
  const steps = (...besonderheiten: string[]) =>
    taskIds({ kind_geboren: ["ja"], e1_erwerb: ["angestellt"], besonderheiten });

  it("both lead to Pflegegrad, but only a disability to a longer Mutterschutz", () => {
    expect(steps("behinderung")).toEqual(expect.arrayContaining([22, 45]));
    expect(steps("chronische_erkrankung")).toContain(45);
    expect(steps("chronische_erkrankung")).not.toContain(22);
    expect(steps("chronische_erkrankung", "mehrlinge")).toEqual(expect.arrayContaining([22, 45]));
  });
});

describe("rules for typical families", () => {
  it("married employees: everything met", () => {
    expect(status(marriedEmployees)).toEqual({
      ELTERNGELD: "met",
      ELTERNZEIT: "met",
      MUTTERSCHUTZ: "met",
      MUTTERSCHAFTSGELD: "met",
    });
  });

  it("single self-employed mother, privately insured: only Elterngeld", () => {
    expect(status(singleSelfEmployed)).toEqual({
      ELTERNGELD: "met",
      ELTERNZEIT: "unmet",
      MUTTERSCHUTZ: "unmet",
      MUTTERSCHAFTSGELD: "unmet",
    });
  });

  it("no Elterngeld with a high income", () => {
    expect(status({ ...marriedEmployees, einkommen: ["hoch"] }).ELTERNGELD).toBe("unmet");
  });

  it("stays open while answers are missing", () => {
    expect(status({})).toEqual({
      ELTERNGELD: "open",
      ELTERNZEIT: "open",
      MUTTERSCHUTZ: "open",
      MUTTERSCHAFTSGELD: "open",
    });
  });
});

describe("getRelevantTasks", () => {
  it("married employees", () => {
    const ids = taskIds(marriedEmployees);

    expect(ids).toEqual(expect.arrayContaining([3, 11, 13, 19, 24, 25, 34, 37]));
    // Not for married parents, not for a low income, nothing special
    for (const id of [14, 15, 28, 29, 8, 9, 10, 22, 41, 45]) expect(ids).not.toContain(id);
  });

  it("single self-employed mother, privately insured with a low income", () => {
    const ids = taskIds(singleSelfEmployed);

    expect(ids).toEqual(expect.arrayContaining([14, 15, 25, 29, 30, 31, 8, 32, 41]));
    // No Mutterschutz, no Elternzeit, no Mutterschaftsgeld, no Grundsicherungsgeld yet
    for (const id of [3, 4, 20, 38, 13, 11, 18, 19, 24, 37, 9]) expect(ids).not.toContain(id);
  });

  it("asks for no Attest for the employer from mothers who only study or go to school", () => {
    expect(taskIds({ e1_erwerb: ["studium"] })).toEqual(expect.arrayContaining([3, 20, 38]));
    expect(taskIds({ e1_erwerb: ["studium"] })).not.toContain(4);
    // With a job as well there is an employer
    expect(taskIds({ e1_erwerb: ["studium", "minijob"] })).toContain(4);
  });

  it("shows the steps that depend on the work if it is not known", () => {
    const mother = taskIds({
      kind_geboren: ["ja"],
      familie: ["allein"],
      e1_erwerb: ["weiss_nicht"],
      e1_versicherung: ["gesetzlich"],
      besonderheiten: ["mehrlinge"],
    });
    expect(mother).toEqual(expect.arrayContaining([3, 4, 13, 18, 19, 20, 22, 24, 38]));

    const otherParent = taskIds({
      familie: ["verheiratet"],
      e1_erwerb: ["nicht_erwerbstaetig"],
      e2_erwerb: ["weiss_nicht"],
    });
    expect(otherParent).toEqual(expect.arrayContaining([11, 13]));
    // These only depend on the mother's work
    for (const id of [3, 4, 18, 19, 20, 22, 24, 38]) expect(otherParent).not.toContain(id);
  });

  it("shows the steps for a low income if the income or Grundsicherungsgeld is not known", () => {
    const unknown = taskIds({ einkommen: ["keine_angabe"], buergergeld: ["weiss_nicht"] });
    expect(unknown).toEqual(expect.arrayContaining([8, 9, 10, 32, 33, 40, 41, 48]));

    const enough = taskIds({ einkommen: ["reicht"] });
    for (const id of [8, 9, 10, 32, 33, 40, 41, 48]) expect(enough).not.toContain(id);
  });

  it("shows no Wohngeld to families who already receive Grundsicherungsgeld", () => {
    const withLowIncome = (buergergeld: string) =>
      taskIds({ einkommen: ["knapp"], buergergeld: [buergergeld] });

    expect(withLowIncome("ja")).not.toContain(40);
    expect(withLowIncome("nein")).toContain(40);
    expect(withLowIncome("weiss_nicht")).toContain(40);
  });

  it("hides nothing because of an answer that is not known", () => {
    const unknown = facts.flatMap((fact): [string, string[]][] =>
      fact.answerOptions
        .filter(({ label }) => ["Weiß ich nicht", "Möchte ich nicht sagen"].includes(label))
        .map(({ value }) => [fact.key, [value]]),
    );
    expect(unknown.map(([key]) => key)).toEqual([
      "familie",
      "e1_erwerb",
      "e2_erwerb",
      "e1_versicherung",
      "e2_versicherung",
      "einkommen",
      "buergergeld",
    ]);

    for (const [key, values] of unknown) {
      expect(getRelevantTasks({ [key]: values }), key).toEqual(tasks);
    }
    expect(getRelevantTasks(Object.fromEntries(unknown))).toEqual(tasks);
  });

  it("keeps the tasks without a rule", () => {
    const withoutRule = tasks.filter((task) => !task.rule).map((task) => task.id);

    expect(taskIds(singleSelfEmployed)).toEqual(expect.arrayContaining(withoutRule));
  });

  it("keeps all tasks while everything is open", () => {
    expect(getRelevantTasks({})).toEqual(tasks);
  });
});
