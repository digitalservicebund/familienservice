import { describe, expect, it } from "vitest";

import { taskContent } from "./content";
import { tasks } from "./data";

describe("detail information of the steps", () => {
  it("has a file for every step that names one", () => {
    for (const task of tasks.filter(({ content }) => content)) {
      expect(taskContent(task), task.title).toContain("kern-body");
    }
  });

  it("shows every tip as a box, whether it is in a blockquote or not", () => {
    const contentOf = (name: string) => taskContent(tasks.find((task) => task.content === name)!)!;

    for (const task of tasks) expect(taskContent(task) ?? "").not.toMatch(/<blockquote>|Tipp:/);
    // One in a blockquote, one plain paragraph
    expect(contentOf("sorgerechtserklaerung").match(/<div class="tip">/g)).toHaveLength(2);
    expect(contentOf("sorgerechtserklaerung")).toContain(
      '<p class="kern-body">Wir empfehlen Ihnen die Abgabe vor der Geburt.</p></div>',
    );
  });

  it("is missing for the steps the design prototype has no text for", () => {
    expect(tasks.filter((task) => !taskContent(task)).map(({ id }) => id)).toEqual([
      8, 11, 16, 18, 20, 22, 24, 28, 35, 45, 46, 47, 48,
    ]);
  });

  it("uses every file but the shorter version about Elternzeit", () => {
    const files = Object.keys(import.meta.glob("./content/*.html", { query: "?raw" }));
    const used = new Set(tasks.map(({ content }) => `./content/${content}.html`));

    expect(files.filter((file) => !used.has(file))).toEqual([
      "./content/vor-der-geburt_elternzeit-beantragen.html",
    ]);
  });
});
