import { describe, expect, it } from "vitest";

import { answersFromFragment, answersToFragment, shareUrl } from "../src/lib/konfigurator/share";

describe("Konfigurator answers in a shared link", () => {
  it("puts the answers into the URL fragment, which browsers never send to the server", () => {
    expect(shareUrl({ rolle: ["anderer-elternteil"] }, "https://example.org/irgendwo?x=1")).toBe(
      "https://example.org/konfigurator/ergebnis#rolle=anderer-elternteil",
    );
  });

  it("reads back what it wrote", () => {
    const answers = { rolle: ["anderer-elternteil"], arbeitszeit: ["bis-32-stunden"] };

    expect(answersFromFragment(`#${answersToFragment(answers)}`)).toEqual(answers);
  });

  it("drops unknown facts and values", () => {
    expect(answersFromFragment("#rolle=gibtsnicht&quatsch=1&erwerbsart=angestellt")).toEqual({
      erwerbsart: ["angestellt"],
    });
    expect(answersToFragment({ rolle: ["gibtsnicht"] })).toBe("");
  });

  it("does not let names from the link become property names", () => {
    const answers = answersFromFragment("#__proto__=x&constructor=y&rolle=anderer-elternteil");

    expect(answers).toEqual({ rolle: ["anderer-elternteil"] });
    expect(Object.getPrototypeOf(answers)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it("handles empty and broken fragments", () => {
    expect(answersFromFragment("")).toEqual({});
    expect(answersFromFragment("#%E0%A4%A")).toEqual({});
  });
});
