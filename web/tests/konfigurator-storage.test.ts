import { afterEach, describe, expect, it, vi } from "vitest";

import { facts } from "../src/lib/konfigurator/data";
import {
  STORAGE_KEY,
  clearAnswers,
  loadAnswers,
  sanitizeAnswers,
  saveAnswers,
} from "../src/lib/konfigurator/storage";
import { resumePath } from "../src/lib/konfigurator/urls";
import { memoryStorage } from "./memory-storage";

describe("Konfigurator storage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("saves and loads answers", () => {
    vi.stubGlobal("localStorage", memoryStorage());
    const answers = { rolle: ["anderer-elternteil"], arbeitszeit: ["gar-nicht"] };

    saveAnswers(answers);

    expect(loadAnswers()).toEqual(answers);
  });

  it("forgets the answers", () => {
    const storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    saveAnswers({ rolle: ["anderer-elternteil"] });

    clearAnswers();

    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadAnswers()).toEqual({});
  });

  it("drops unknown facts and values", () => {
    expect(
      sanitizeAnswers({ rolle: ["gibtsnicht"], quatsch: ["1"], arbeitszeit: "gar-nicht" }),
    ).toEqual({});
  });

  it("ignores unusable stored values", () => {
    vi.stubGlobal("localStorage", memoryStorage({ [STORAGE_KEY]: "{kaputt" }));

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
