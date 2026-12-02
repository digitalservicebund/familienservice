import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import Heading from "../src/components/kern/Heading.astro";

describe("Heading", () => {
  it.each([
    [1, '<h1 class="kern-heading-x-large">Titel</h1>'],
    [2, '<h2 class="kern-heading-large">Titel</h2>'],
    [3, '<h3 class="kern-heading-medium">Titel</h3>'],
    [4, '<h4 class="kern-heading-small">Titel</h4>'],
  ] as const)("renders level %i as KERN heading", async (level, expected) => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(Heading, {
      props: { level },
      slots: { default: "Titel" },
    });

    expect(html).toContain(expected);
  });
});
