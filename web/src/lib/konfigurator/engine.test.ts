import { describe, expect, it } from "vitest";

import { type Answers, evaluate, getRelevantTasks, isAsked, isPast } from "./engine";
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
  it("UND, ODER, NICHT", () => {
    const married = { familie: ["verheiratet"] };

    // UND: one part unmet is enough
    expect(evaluate(rules.STEUERKLASSE.condition, { familie: ["paar"] })).toBe("unmet");
    expect(evaluate(rules.STEUERKLASSE.condition, married)).toBe("open");
    // ODER: one part met is enough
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
    // NICHT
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

    expect(isAsked(fact("besonderheiten"), {})).toBe(true);
    expect(isAsked(fact("besonderheiten"), { kind_geboren: ["ja"] })).toBe(true);
    expect(isAsked(fact("besonderheiten"), { kind_geboren: ["nein"] })).toBe(false);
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

describe("Besonderheiten", () => {
  it("only count once the child is born", () => {
    const twins = { e1_erwerb: ["angestellt"], besonderheiten: ["mehrlinge"] };

    expect(evaluate(rules.MUTTERSCHUTZ_VERLAENGERT.condition, twins)).toBe("met");
    expect(
      evaluate(rules.MUTTERSCHUTZ_VERLAENGERT.condition, { ...twins, kind_geboren: ["ja"] }),
    ).toBe("met");
    // Not asked before the birth: nothing chosen
    expect(
      evaluate(rules.MUTTERSCHUTZ_VERLAENGERT.condition, {
        e1_erwerb: ["angestellt"],
        kind_geboren: ["nein"],
      }),
    ).toBe("unmet");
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

  it("single self-employed mother: Elterngeld and Mutterschaftsgeld", () => {
    expect(status(singleSelfEmployed)).toEqual({
      ELTERNGELD: "met",
      ELTERNZEIT: "unmet",
      MUTTERSCHUTZ: "unmet",
      MUTTERSCHAFTSGELD: "met",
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

    expect(ids).toEqual(expect.arrayContaining([3, 11, 13, 19, 24, 25, 34, 37, 49]));
    // Not for married parents, not for a low income, nothing special
    for (const id of [14, 15, 28, 29, 8, 9, 10, 22, 41, 45]) expect(ids).not.toContain(id);
  });

  it("single self-employed mother, privately insured with a low income", () => {
    const ids = taskIds(singleSelfEmployed);

    expect(ids).toEqual(expect.arrayContaining([14, 15, 18, 19, 25, 29, 30, 31, 8, 32, 41, 49]));
    // No Mutterschutz, no Elternzeit, no Mutterschaftsgeld from the Krankenkasse, no Bürgergeld yet
    for (const id of [3, 4, 20, 38, 13, 11, 24, 37, 9]) expect(ids).not.toContain(id);
  });

  it("keeps the tasks without a rule", () => {
    const withoutRule = tasks.filter((task) => !task.rule).map((task) => task.id);

    expect(taskIds(singleSelfEmployed)).toEqual(expect.arrayContaining(withoutRule));
  });

  it("keeps all tasks while everything is open", () => {
    expect(getRelevantTasks({})).toEqual(tasks);
  });
});
