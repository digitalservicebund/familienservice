import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, describe, expect, it, vi } from "vitest";

import FamilienleistungPage from "./[slug].astro";
import { mockStrapi } from "../../lib/strapi-mock";

afterEach(() => {
  vi.unstubAllGlobals();
});

const elterngeld = {
  name: "Elterngeld",
  slug: "elterngeld",
  kurzbeschreibung: "Geld für Eltern",
  beschreibung:
    "Das Elterngeld ist **steuerfrei**.\n\n| Monat | Betrag |\n| --- | --- |\n| 1 | 300 Euro |",
  artikelgruppen: [
    {
      titel: "Wer Elterngeld bekommen kann",
      artikel: [{ titel: "Was ist Elterngeld?", slug: "was-ist-elterngeld" }],
    },
    { titel: "Leere Gruppe", artikel: [] },
  ],
  FAQ: [{ frage: "Kann ich Elterngeld bekommen?", antwort: "Ja, *wenn* …" }],
};

async function render(slug: string) {
  const container = await AstroContainer.create();
  return container.renderToResponse(FamilienleistungPage, { params: { slug } });
}

describe("Familienleistung page", () => {
  it("loads the Familienleistung by slug with its FAQ", async () => {
    const fetchMock = mockStrapi([elterngeld]);
    await render("elterngeld");

    const url = fetchMock.mock.calls[0][0];
    expect(url.pathname).toBe("/api/familienleistungen");
    expect(url.searchParams.get("filters[slug][$eq]")).toBe("elterngeld");
    expect(url.searchParams.get("populate[FAQ]")).toBe("true");
  });

  it("renders name, Kurzbeschreibung and the Markdown Beschreibung incl. tables", async () => {
    mockStrapi([elterngeld]);
    const response = await render("elterngeld");
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain('<h1 class="kern-heading-x-large">Elterngeld</h1>');
    expect(html).toContain("Geld für Eltern");
    expect(html).toContain("<strong>steuerfrei</strong>");
    expect(html).toContain('<td class="kern-table__cell">300 Euro</td>');
  });

  it("lists the Artikel per group and leaves out empty groups", async () => {
    mockStrapi([elterngeld]);
    const html = await (await render("elterngeld")).text();

    expect(html).toMatch(
      /Wer Elterngeld bekommen kann<\/h2>[\s\S]*href="\/artikel\/was-ist-elterngeld"/,
    );
    expect(html).not.toContain("Leere Gruppe");
  });

  it("renders the FAQ as KERN accordions", async () => {
    mockStrapi([elterngeld]);
    const html = await (await render("elterngeld")).text();

    expect(html).toContain('<div class="kern-accordion-group">');
    expect(html).toContain('<details class="kern-accordion">');
    expect(html).toContain('<span class="kern-title">Kann ich Elterngeld bekommen?</span>');
    expect(html).toContain("<em>wenn</em>");
  });

  it("answers 404 for an unknown slug", async () => {
    mockStrapi([]);
    const response = await render("gibt-es-nicht");

    expect(response.status).toBe(404);
    expect(await response.text()).toContain("Diese Familienleistung gibt es nicht");
  });
});
