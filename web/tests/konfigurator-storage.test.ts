// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import { facts } from "../src/lib/konfigurator/data";
import {
  STORAGE_KEY,
  clearAnswers,
  loadAnswers,
  sanitizeAnswers,
  saveAnswers,
} from "../src/lib/konfigurator/storage";
import { resumePath } from "../src/lib/konfigurator/urls";

describe("Konfigurator storage", () => {
  // The jsdom environment has one localStorage for all tests of this file
  beforeEach(() => {
    localStorage.clear();
  });

  it("saves and loads answers", () => {
    const answers = { rolle: ["anderer-elternteil"], arbeitszeit: ["gar-nicht"] };

    saveAnswers(answers);

    expect(loadAnswers()).toEqual(answers);
  });

  it("forgets the answers", () => {
    saveAnswers({ rolle: ["anderer-elternteil"] });

    clearAnswers();

    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadAnswers()).toEqual({});
  });

  it("drops unknown facts and values", () => {
    expect(
      sanitizeAnswers({ rolle: ["gibtsnicht"], quatsch: ["1"], arbeitszeit: "gar-nicht" }),
    ).toEqual({});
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
      expect(() => saveAnswers({ rolle: ["anderer-elternteil"] })).not.toThrow();
      expect(() => clearAnswers()).not.toThrow();
    } finally {
      if (original) Object.defineProperty(globalThis, "localStorage", original);
      else delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  });
});

describe("resumePath", () => {
  it("continues at the first unanswered question", () => {
    expect(resumePath({ rolle: ["anderer-elternteil"] })).toBe("/konfigurator/erwerbsart");
  });

  it("leads to the result once every question is answered", () => {
    const answers = Object.fromEntries(
      facts.map((fact) => [fact.key, [fact.answerOptions[0].value]]),
    );

    expect(resumePath(answers)).toBe("/konfigurator/ergebnis");
  });
});
