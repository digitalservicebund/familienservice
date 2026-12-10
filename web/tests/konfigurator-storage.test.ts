import { describe, expect, it } from "vitest";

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
  it("saves and loads answers", () => {
    const storage = memoryStorage();
    const answers = { rolle: ["anderer-elternteil"], arbeitszeit: ["gar-nicht"] };

    saveAnswers(answers, storage);

    expect(loadAnswers(storage)).toEqual(answers);
  });

  it("forgets the answers", () => {
    const storage = memoryStorage();
    saveAnswers({ rolle: ["anderer-elternteil"] }, storage);

    clearAnswers(storage);

    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadAnswers(storage)).toEqual({});
  });

  it("drops unknown facts and values", () => {
    expect(
      sanitizeAnswers({ rolle: ["gibtsnicht"], quatsch: ["1"], arbeitszeit: "gar-nicht" }),
    ).toEqual({});
  });

  it("ignores unusable stored values", () => {
    expect(loadAnswers(memoryStorage({ [STORAGE_KEY]: "{kaputt" }))).toEqual({});
  });

  it("works without storage (e.g. blocked by the browser)", () => {
    const blocked = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    } as unknown as Storage;

    expect(loadAnswers(blocked)).toEqual({});
    expect(() => saveAnswers({ rolle: ["anderer-elternteil"] }, blocked)).not.toThrow();
    expect(() => clearAnswers(blocked)).not.toThrow();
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
