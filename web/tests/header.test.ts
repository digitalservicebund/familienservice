import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import Header from "../src/components/Header.astro";

async function render(path: string) {
  const container = await AstroContainer.create();
  return container.renderToString(Header, { request: new Request(`http://localhost${path}`) });
}

const currentLinks = (html: string) => html.match(/href="[^"]*" aria-current="[^"]*"/g);

describe("header", () => {
  it("renders the Kopfzeile and the main navigation as horizontal KERN navbar", async () => {
    const html = await render("/");

    expect(html).toContain('<div class="kern-kopfzeile">');
    expect(html).toMatch(/<nav aria-label="Hauptnavigation">\s*<ul class="kern-navbar">/);
    expect(html).toContain('href="/familienleistungen"');
    expect(html).toContain('href="/konfigurator"');
  });

  it("links to the start page with the home icon and a label for screen readers", async () => {
    const html = await render("/");

    expect(html).toMatch(
      /href="\/"[^>]*>\s*<span class="kern-icon kern-icon--home" aria-hidden="true"><\/span>\s*<span class="kern-label kern-sr-only">Startseite<\/span>/,
    );
  });

  it.each([
    ["/", 'href="/" aria-current="page"'],
    ["/familienleistungen", 'href="/familienleistungen" aria-current="page"'],
    ["/familienleistungen/elterngeld", 'href="/familienleistungen" aria-current="true"'],
    ["/konfigurator", 'href="/konfigurator" aria-current="page"'],
    ["/konfigurator/ergebnis", 'href="/konfigurator" aria-current="true"'],
  ])("marks the navigation item on %s as current", async (path, currentLink) => {
    expect(currentLinks(await render(path))).toEqual([currentLink]);
  });
});
