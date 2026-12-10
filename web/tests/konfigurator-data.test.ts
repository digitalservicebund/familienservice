import { describe, expect, it } from "vitest";

import { facts, familienleistungen, tasks } from "../src/lib/konfigurator/data";

const conditions = familienleistungen.flatMap((familienleistung) =>
  familienleistung.requirements.flat(),
);

describe("Konfigurator data", () => {
  it("has unique keys", () => {
    const isUnique = (keys: unknown[]) => new Set(keys).size === keys.length;

    expect(isUnique(familienleistungen.map((familienleistung) => familienleistung.slug))).toBe(
      true,
    );
    expect(isUnique(facts.map((fact) => fact.key))).toBe(true);
    for (const fact of facts) {
      expect(isUnique(fact.answerOptions.map((answerOption) => answerOption.value)), fact.key).toBe(
        true,
      );
    }
    expect(isUnique(tasks.map((task) => task.id))).toBe(true);
  });

  it("asks every fact a condition depends on", () => {
    for (const condition of conditions) expect(facts).toContain(condition.fact);
  });

  it("asks only facts a condition depends on", () => {
    const usedFacts = conditions.map((condition) => condition.fact);
    for (const fact of facts) expect(usedFacts, fact.key).toContain(fact);
  });

  it("has matching values for every condition", () => {
    for (const condition of conditions) {
      expect(condition.matchingValues, condition.fact.key).not.toHaveLength(0);
    }
  });
});
