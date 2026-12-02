import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import Accordion from "../src/components/kern/Accordion.astro";
import AccordionGroup from "../src/components/kern/AccordionGroup.astro";

async function renderAccordion(props: { title: string; open?: boolean }) {
  const container = await AstroContainer.create();
  return container.renderToString(Accordion, { props, slots: { default: "<p>Ja.</p>" } });
}

describe("Accordion", () => {
  it("renders a closed KERN accordion with the title and the slot as body", async () => {
    const html = await renderAccordion({ title: "Kann ich Elterngeld bekommen?" });

    expect(html).toContain('<details class="kern-accordion">');
    expect(html).toContain('<summary class="kern-accordion__header">');
    expect(html).toContain('<span class="kern-title">Kann ich Elterngeld bekommen?</span>');
    expect(html).toMatch(/<section class="kern-accordion__body">\s*<p>Ja\.<\/p>\s*<\/section>/);
  });

  it("can start open", async () => {
    const html = await renderAccordion({ title: "Wie lange dauert es?", open: true });

    expect(html).toContain('<details class="kern-accordion" open>');
  });
});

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
