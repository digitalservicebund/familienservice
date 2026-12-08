import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import IndexPage from "../src/pages/index.astro";

async function render() {
  const container = await AstroContainer.create();
  return container.renderToString(IndexPage);
}

describe("index page", () => {
  it("renders the layout with the KERN header", async () => {
    const html = await render();

    expect(html).toContain('<html lang="de">');
    expect(html).toContain('<header class="kern-header kern-header--border-bottom">');
    expect(html).toContain("Offizielle Website – Bundesrepublik Deutschland");
  });

  it("leads to the Konfigurator and to the Familienleistungen", async () => {
    const html = await render();

    expect(html).toContain(
      '<h1 class="kern-heading-x-large">Was ist für Sie wichtig, wenn Sie Eltern werden?</h1>',
    );
    expect(html).toContain('<a class="kern-btn kern-btn--primary" href="/konfigurator">');
    expect(html).toContain('<a class="kern-link" href="/familienleistungen">');
  });
});
