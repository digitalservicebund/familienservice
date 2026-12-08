import { describe, expect, it } from "vitest";

import { facts, requirements, tasks } from "../src/lib/konfigurator/data";

const conditions = Object.values(requirements).flat(2);

describe("Konfigurator data", () => {
  it("has unique keys", () => {
    const isUnique = (keys: unknown[]) => new Set(keys).size === keys.length;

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

  it("has matching values for every condition", () => {
    for (const condition of conditions) {
      const name = `${condition.fact.key} (${condition.citation})`;
      expect(condition.matchingValues, name).not.toHaveLength(0);
    }
  });
});
