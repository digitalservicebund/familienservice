import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

import { facts, rules } from "./data";
import {
  conditionalOptions,
  connector,
  factsOf,
  followUps,
  initOverview,
  tasksOf,
  visibleLabels,
} from "./overview";
import type { Expression, Fact } from "./types";

const fact = (key: string) => facts.find((other) => other.key === key)!;

describe("overview", () => {
  it("shows the other answers instead of a negation", () => {
    const einkommen = { fact: fact("einkommen"), matchingValues: ["hoch"] };
    expect(visibleLabels(einkommen)).toEqual(["Hoch (zu versteuerndes Einkommen über 175.000 €)"]);
    expect(visibleLabels(einkommen, true)).toEqual(["Es reicht", "Es ist knapp oder reicht nicht"]);
  });

  it("negates only questions with a single answer", () => {
    // With several answers, "not A" can't be shown as "B": both may be chosen
    const negatedTypes = (expression: Expression, negated = false): string[] => {
      if ("fact" in expression) return negated ? [expression.fact.type] : [];
      if ("not" in expression) return negatedTypes(expression.not, !negated);
      const parts = "all" in expression ? expression.all : expression.any;
      return parts.flatMap((part) => negatedTypes(part, negated));
    };
    for (const { key, condition } of Object.values(rules)) {
      expect(
        negatedTypes(condition).filter((type) => type !== "single"),
        key,
      ).toEqual([]);
    }
  });

  it("finds the follow-up questions and the answers that lead to them", () => {
    const keys = (key: string) =>
      followUps(fact(key)).map(({ answers, facts: next }) => [answers, next.map((f) => f.key)]);
    expect(keys("kind_geboren")).toEqual([]);
    expect(keys("einkommen")).toEqual([
      [["Es ist knapp oder reicht nicht", "Möchte ich nicht sagen"], ["buergergeld"]],
    ]);
    expect(keys("familie")).toEqual([
      [
        [
          "Wir sind verheiratet",
          "Wir sind ein Paar, aber nicht verheiratet",
          "Wir sind zwei Mütter (verheiratet oder nicht)",
          "Wir sind getrennt, kümmern uns aber beide",
          "Möchte ich nicht sagen",
        ],
        ["e2_erwerb", "e2_versicherung"],
      ],
    ]);
    expect(keys("e1_erwerb")).toEqual([]);
  });

  it("finds the answers that are only offered after another answer", () => {
    expect(conditionalOptions(fact("besonderheiten"))).toEqual([
      { label: "Frühgeburt", after: "Kind schon geboren: Ja" },
    ]);
    expect(conditionalOptions(fact("familie"))).toEqual([]);
  });

  it("has a place in the tree for every question", () => {
    const withFollowUps = (other: Fact): Fact[] => [
      other,
      ...followUps(other).flatMap((branch) => branch.facts.flatMap(withFollowUps)),
    ];
    const inTree = facts.filter(({ askIf }) => !askIf).flatMap(withFollowUps);
    expect(inTree.map(({ key }) => key).sort()).toEqual(facts.map(({ key }) => key).sort());
  });

  it("finds the questions of a rule and the steps of a question", () => {
    expect(factsOf(rules.STEUERKLASSE.condition).map(({ key }) => key)).toEqual([
      "familie",
      "e1_erwerb",
      "e2_erwerb",
    ]);
    expect(tasksOf(fact("buergergeld")).map(({ id }) => id)).toEqual([9, 40, 41, 48]);
    expect(tasksOf(fact("e2_versicherung"))).toEqual([]);
  });

  it("swaps und and oder if negated", () => {
    expect(connector({ all: [] })).toBe("und");
    expect(connector({ any: [] })).toBe("oder");
    expect(connector({ all: [] }, true)).toBe("oder");
    expect(connector({ any: [] }, true)).toBe("und");
  });

  it("filters the steps by question", () => {
    const { document, Event } = new JSDOM(`
      <select data-overview-filter>
        <option value=""></option><option value="familie"></option>
      </select>
      <p data-overview-count></p>
      <div data-overview-section><p id="a" data-overview-step="familie e1_erwerb"></p></div>
      <div data-overview-section><p id="b" data-overview-step=""></p></div>`).window;
    const shown = () =>
      [...document.querySelectorAll("[data-overview-section]:not([hidden]) p:not([hidden])")].map(
        ({ id }) => id,
      );
    const select = document.querySelector("select")!;
    const filter = (value: string) => {
      select.value = value;
      select.dispatchEvent(new Event("change"));
    };
    initOverview(document);
    expect(shown()).toEqual(["a", "b"]);

    filter("familie");
    expect(shown()).toEqual(["a"]);
    expect(document.querySelector("[data-overview-count]")?.textContent).toBe("1 von 2 Schritten");
    filter("");
    expect(shown()).toEqual(["a", "b"]);
  });
});
