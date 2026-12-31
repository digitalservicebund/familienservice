// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import { facts } from "./data";
import {
  MARKS_KEY,
  STORAGE_KEY,
  clearAnswers,
  loadAnswers,
  loadMarks,
  sanitizeAnswers,
  saveAnswers,
} from "./storage";
import { nextPath, previousPath, resumePath } from "./urls";

const fact = (key: string) => facts.find((other) => other.key === key)!;

describe("Konfigurator storage", () => {
  // The jsdom environment has one localStorage for all tests of this file
  beforeEach(() => {
    localStorage.clear();
  });

  it("saves and loads answers", () => {
    const answers = {
      bezugsdatum: ["2027-03-01"],
      familie: ["paar"],
      e1_erwerb: ["angestellt", "minijob"],
    };

    saveAnswers(answers);

    expect(loadAnswers()).toEqual(answers);
  });

  it("forgets the answers", () => {
    saveAnswers({ familie: ["paar"] });

    clearAnswers();

    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadAnswers()).toEqual({});
  });

  it("drops unknown marks and steps", () => {
    localStorage.setItem(MARKS_KEY, '{"1":"done","2":"quatsch","99":"done"}');
    expect(loadMarks()).toEqual({ 1: "done" });

    localStorage.setItem(MARKS_KEY, "{kaputt");
    expect(loadMarks()).toEqual({});
  });

  it("drops unknown facts and values", () => {
    expect(
      sanitizeAnswers({ familie: ["gibtsnicht"], quatsch: ["1"], einkommen: "reicht" }),
    ).toEqual({});
  });

  it("keeps one answer for single choice questions and only real dates", () => {
    expect(
      sanitizeAnswers({
        familie: ["paar", "allein"],
        bezugsdatum: ["2027-02-30"],
        kind_geboren: ["ja"],
      }),
    ).toEqual({ familie: ["paar"], kind_geboren: ["ja"] });
    expect(sanitizeAnswers({ bezugsdatum: ["1.3.2027"] })).toEqual({});
  });

  it("drops the answers to skipped questions", () => {
    expect(sanitizeAnswers({ familie: ["allein"], e2_erwerb: ["angestellt"] })).toEqual({
      familie: ["allein"],
    });
    expect(sanitizeAnswers({ einkommen: ["reicht"], buergergeld: ["ja"] })).toEqual({
      einkommen: ["reicht"],
    });
  });

  it("keeps no answer that can't be combined next to others", () => {
    expect(sanitizeAnswers({ e1_erwerb: ["minijob", "weiss_nicht"] })).toEqual({
      e1_erwerb: ["minijob"],
    });
    expect(sanitizeAnswers({ besonderheiten: ["keine", "mehrlinge", "behinderung"] })).toEqual({
      besonderheiten: ["mehrlinge", "behinderung"],
    });
    expect(sanitizeAnswers({ besonderheiten: ["keine"] })).toEqual({ besonderheiten: ["keine"] });
  });

  it("drops an answer that is not offered, e.g. Frühgeburt before the birth", () => {
    expect(
      sanitizeAnswers({ kind_geboren: ["nein"], besonderheiten: ["mehrlinge", "fruehgeburt"] }),
    ).toEqual({ kind_geboren: ["nein"], besonderheiten: ["mehrlinge"] });
    // Nothing left: the question is asked again
    expect(sanitizeAnswers({ kind_geboren: ["nein"], besonderheiten: ["fruehgeburt"] })).toEqual({
      kind_geboren: ["nein"],
    });
    expect(sanitizeAnswers({ kind_geboren: ["ja"], besonderheiten: ["fruehgeburt"] })).toEqual({
      kind_geboren: ["ja"],
      besonderheiten: ["fruehgeburt"],
    });
  });

  it("ignores unusable stored values", () => {
    localStorage.setItem(STORAGE_KEY, "{kaputt");

    expect(loadAnswers()).toEqual({});
  });

  it("works without storage (e.g. blocked by the browser)", () => {
    // Blocked storage: even accessing localStorage throws
    const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("SecurityError");
      },
    });
    try {
      expect(loadAnswers()).toEqual({});
      expect(() => saveAnswers({ familie: ["paar"] })).not.toThrow();
      expect(() => clearAnswers()).not.toThrow();
    } finally {
      if (original) Object.defineProperty(globalThis, "localStorage", original);
      else delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  });
});

describe("resumePath", () => {
  it("continues at the first unanswered question", () => {
    expect(resumePath({ kind_geboren: ["ja"] })).toBe("/konfigurator/bezugsdatum");
  });

  it("passes over skipped questions", () => {
    expect(
      resumePath({
        kind_geboren: ["ja"],
        bezugsdatum: ["2026-12-01"],
        familie: ["allein"],
        e1_erwerb: ["angestellt"],
      }),
    ).toBe("/konfigurator/e1_versicherung");
  });

  it("leads to the result once every question is answered", () => {
    const answers = Object.fromEntries(
      facts.map((fact) => [
        fact.key,
        [fact.type === "date" ? "2027-03-01" : fact.answerOptions[0].value],
      ]),
    );

    expect(resumePath(answers)).toBe("/konfigurator/ergebnis");
  });
});

describe("nextPath and previousPath", () => {
  it("lead through the questions that are asked", () => {
    expect(nextPath(fact("e1_erwerb"), { familie: ["paar"] })).toBe("/konfigurator/e2_erwerb");
    expect(nextPath(fact("e1_erwerb"), { familie: ["allein"] })).toBe(
      "/konfigurator/e1_versicherung",
    );
    expect(previousPath(fact("e1_versicherung"), { familie: ["allein"] })).toBe(
      "/konfigurator/e1_erwerb",
    );

    expect(nextPath(fact("einkommen"), { einkommen: ["knapp"] })).toBe("/konfigurator/buergergeld");
    expect(nextPath(fact("einkommen"), { einkommen: ["hoch"] })).toBe(
      "/konfigurator/besonderheiten",
    );
  });

  it("start at the intro and end at the result", () => {
    expect(previousPath(facts[0], {})).toBe("/konfigurator");
    expect(nextPath(facts.at(-1)!, {})).toBe("/konfigurator/ergebnis");
    // The last question is asked before the birth too
    expect(nextPath(fact("einkommen"), { kind_geboren: ["nein"], einkommen: ["reicht"] })).toBe(
      "/konfigurator/besonderheiten",
    );
  });
});
