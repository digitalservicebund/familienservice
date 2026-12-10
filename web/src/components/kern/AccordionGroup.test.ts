import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import AccordionGroup from "./AccordionGroup.astro";

describe("AccordionGroup", () => {
  it("wraps the accordions in the KERN group", async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(AccordionGroup, {
      slots: { default: '<details class="kern-accordion"></details>' },
    });

    expect(html).toMatch(
      /<div class="kern-accordion-group">\s*<details class="kern-accordion"><\/details>\s*<\/div>/,
    );
  });
});
