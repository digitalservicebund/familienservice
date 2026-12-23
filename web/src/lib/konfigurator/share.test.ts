import { describe, expect, it } from "vitest";

import { answersFromFragment, answersToFragment, shareUrl } from "./share";

describe("Konfigurator answers in a shared link", () => {
  it("puts the answers into the URL fragment, which browsers never send to the server", () => {
    expect(shareUrl({ familie: ["allein"] }, "https://example.org/irgendwo?x=1")).toBe(
      "https://example.org/konfigurator/ergebnis#familie=allein",
    );
  });

  it("reads back what it wrote, dates and multiple answers included", () => {
    const answers = {
      kind_geboren: ["nein"],
      bezugsdatum: ["2027-03-01"],
      familie: ["verheiratet"],
      e1_erwerb: ["angestellt", "minijob"],
    };

    expect(answersFromFragment(`#${answersToFragment(answers)}`)).toEqual(answers);
  });

  it("drops unknown facts and values", () => {
    expect(answersFromFragment("#familie=gibtsnicht&quatsch=1&e1_erwerb=angestellt")).toEqual({
      e1_erwerb: ["angestellt"],
    });
    expect(answersFromFragment("#bezugsdatum=2027-02-30")).toEqual({});
    expect(answersFromFragment("#bezugsdatum=2027-13-01")).toEqual({});
    expect(answersToFragment({ familie: ["gibtsnicht"] })).toBe("");
  });

  it("drops answers to questions that are not asked", () => {
    // The other parent's job is not asked of single parents
    expect(answersFromFragment("#familie=allein&e2_erwerb=angestellt")).toEqual({
      familie: ["allein"],
    });
  });

  it("does not let names from the link become property names", () => {
    const answers = answersFromFragment("#__proto__=x&constructor=y&familie=allein");

    expect(answers).toEqual({ familie: ["allein"] });
    expect(Object.getPrototypeOf(answers)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it("handles empty and broken fragments", () => {
    expect(answersFromFragment("")).toEqual({});
    expect(answersFromFragment("#%E0%A4%A")).toEqual({});
  });
});
