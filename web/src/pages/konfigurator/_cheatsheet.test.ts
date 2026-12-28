import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import { facts, tasks } from "../../lib/konfigurator/data";
import OverviewPage from "./cheatsheet.astro";

describe("cheatsheet of all steps", () => {
  it("shows every step and when it is visible, not for search engines", async () => {
    const container = await AstroContainer.create();
    const response = await container.renderToResponse(OverviewPage, {
      request: new Request("http://localhost/konfigurator/cheatsheet"),
    });
    const html = await response.text();

    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
    for (const task of tasks) expect(html).toContain(`id="schritt-${task.id}"`);
    expect(html.match(/Sichtbar bei:/g)).toHaveLength(tasks.filter((task) => task.rule).length);
    for (const { key } of facts) expect(html).toContain(`data-question="${key}"`);
    // Once in the introduction, and at every step that is only relevant before the birth
    expect(html.match(/Nur vor Geburt relevant/g)).toHaveLength(
      1 + tasks.filter((task) => task.beforeBirth).length,
    );
    // Only answers that make a step visible, no negation
    expect(html).not.toContain("kern-badge--danger");
  });
});
