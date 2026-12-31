import { readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { facts, rules, tasks } from "./data";
import { parseSpan } from "./deadline";
import type { Condition, Expression, Task } from "./types";

function conditionsOf(expression: Expression): Condition[] {
  if ("fact" in expression) return [expression];
  if ("not" in expression) return conditionsOf(expression.not);
  return ("all" in expression ? expression.all : expression.any).flatMap(conditionsOf);
}

const ruleConditions = Object.values(rules).flatMap(({ condition, certainIf }) => [
  ...conditionsOf(condition),
  ...(certainIf ? conditionsOf(certainIf) : []),
]);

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

  // The CMS creates its Checklisten-Detailseiten from these files, see cms/README.md
  it("has a seed file in the CMS for the detail page of every step, and no other", () => {
    const folder = new URL("../../../../cms/seed/checklisten-detailseiten/", import.meta.url);
    const files = readdirSync(folder).filter((file) => file.endsWith(".md"));

    expect(new Set(files)).toEqual(new Set(tasks.map(({ content }) => `${content}.md`)));
  });

  it("names every rule by its key", () => {
    for (const [key, rule] of Object.entries(rules)) expect(rule.key).toBe(key);
  });

  it("asks every fact a rule depends on", () => {
    for (const condition of ruleConditions) expect(facts).toContain(condition.fact);
  });

  it("only skips a question or an answer depending on the questions before it", () => {
    facts.forEach((fact, index) => {
      const askIfs = [fact, ...fact.answerOptions].flatMap(({ askIf }) => askIf ?? []);
      for (const condition of askIfs.flatMap(conditionsOf)) {
        expect(facts.slice(0, index), fact.key).toContain(condition.fact);
      }
    });
  });

  it("has known matching values for every condition", () => {
    const conditions = [
      ...ruleConditions,
      ...facts
        .flatMap((fact) => [fact, ...fact.answerOptions])
        .flatMap(({ askIf }) => (askIf ? conditionsOf(askIf) : [])),
    ];
    for (const condition of conditions) {
      expect(condition.matchingValues, condition.fact.key).not.toHaveLength(0);
      const values = condition.fact.answerOptions.map((answerOption) => answerOption.value);
      for (const value of condition.matchingValues)
        expect(values, condition.fact.key).toContain(value);
    }
  });

  it("has answer options for every question but the date", () => {
    for (const fact of facts) {
      expect(fact.answerOptions.length === 0, fact.key).toBe(fact.type === "date");
    }
  });

  it("can't combine Weiß ich nicht and Nichts davon with other answers", () => {
    for (const { key, type, answerOptions } of facts) {
      const exclusive = answerOptions
        .filter((option) => option.exclusive)
        .map(({ label }) => label);
      const expected = answerOptions
        .map(({ label }) => label)
        .filter((label) =>
          ["Weiß ich nicht", "Möchte ich nicht sagen", "Nichts davon"].includes(label),
        );
      // With a single answer there is nothing to combine
      expect(exclusive, key).toEqual(type === "multiple" ? expected : []);
    }
  });

  it("uses every rule for a checklist step, but those for the deadline of step 25", () => {
    const usedRules = tasks.map((task) => task.rule);
    const forDeadline = [
      rules.FAMILIENVERSICHERUNG_EINKOMMENSABHAENGIG,
      rules.PRIVAT_VERSICHERT,
      rules.GKV_MOEGLICH,
    ];
    for (const rule of Object.values(rules)) {
      if (forDeadline.includes(rule)) expect(usedRules, rule.key).not.toContain(rule);
      else expect(usedRules, rule.key).toContain(rule);
    }
  });

  it("marks the steps only relevant before the birth", () => {
    expect(tasks.filter((task) => task.beforeBirth).map((task) => task.id)).toEqual([
      1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 18, 20,
    ]);
  });

  it("sends students and pupils to their school or university, not only to an employer", () => {
    for (const id of [3, 20, 22, 38]) {
      expect(tasks.find((task) => task.id === id)?.where, String(id)).toBe(
        "Arbeitgeber, Schule oder Hochschule",
      );
    }
  });

  it("computes the deadlines and recommendations written relative to the ET or the birth", () => {
    const computed = (text?: string) => text !== undefined && parseSpan(text) !== undefined;

    /** Also the part in braces, or each of several deadlines, if they depend on the answers */
    const texts = ({ deadline }: Task) => {
      if (typeof deadline !== "object") return [deadline];
      if ("options" in deadline) return deadline.options.map(({ text }) => text);
      return [/\{(.+)\}/.exec(deadline.text)?.[1]];
    };

    expect(tasks.filter((task) => texts(task).some(computed)).map((task) => task.id)).toEqual([
      8, 9, 10, 18, 20, 22, 23, 25, 27, 34, 35,
    ]);
    expect(tasks.filter((task) => computed(task.recommendation)).map((task) => task.id)).toEqual([
      10, 19, 29, 32, 36,
    ]);
    // Every step says when
    for (const task of tasks) {
      expect(task.deadline ?? task.recommendation, String(task.id)).toBeTruthy();
    }
  });

  it("has the checklist steps 1 to 48, without 21", () => {
    expect(tasks.map((task) => task.id)).toEqual(
      Array.from({ length: 48 }, (_, index) => index + 1).filter((id) => id !== 21),
    );
  });
});
