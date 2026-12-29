import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mockStrapi } from "../../../lib/strapi-mock";
import TaskPage from "./[id].astro";

const mutterschutzlohn = {
  einleitung: "Sie können [Mutterschutzlohn](https://example.org) bekommen.",
  wann: "So schnell wie möglich\n\n> Fragen Sie früh nach.",
  wo: null,
  unterlagen: "- Ärztliches Attest",
  artikel: [],
  familienleistungen: [],
};

beforeEach(() => {
  mockStrapi([mutterschutzlohn]);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function render(id: string) {
  const container = await AstroContainer.create();
  return container.renderToResponse(TaskPage, {
    params: { id },
    request: new Request(`http://localhost/konfigurator/schritt/${id}`),
  });
}

describe("Konfigurator detail page of a step", () => {
  it("shows when and where from the code, and the texts from the CMS", async () => {
    const fetchMock = mockStrapi([mutterschutzlohn]);
    const response = await render("4");
    const html = await response.text();

    expect(fetchMock.mock.calls[0][0].searchParams.get("filters[schluessel][$eq]")).toBe(
      "mutterschutzlohn",
    );
    expect(response.status).toBe(200);
    expect(html).toMatch(
      /<h1[^>]*>Bei Beschäftigungsverbot: Attest beim Arbeitgeber vorlegen<\/h1>/,
    );
    expect(html).toContain("Empfehlung: so schnell wie möglich");
    expect(html).toContain('<a href="https://example.org" class="kern-link">Mutterschutzlohn</a>');
    expect(html).toMatch(/<h2 class="kern-heading-medium"[^>]*>Unterlagen<\/h2>/);
    expect(html).toMatch(/<div class="tip">[\s\S]*Fragen Sie früh nach\./);
  });

  it("leaves out the headings of empty fields", async () => {
    const html = await (await render("4")).text();

    expect(html).toContain("Wann?</h2>");
    expect(html).not.toContain("Wo?</h2>");
  });

  it("links Artikel and Familienleistungen, if there are any", async () => {
    expect(await (await render("4")).text()).not.toContain("Mehr dazu");

    mockStrapi([
      {
        ...mutterschutzlohn,
        artikel: [{ titel: "Was ist Mutterschutz?", slug: "was-ist-mutterschutz" }],
        familienleistungen: [{ name: "Mutterschutz", slug: "mutterschutz" }],
      },
    ]);
    expect(await (await render("4")).text()).toMatch(
      /Mehr dazu<\/h2>[\s\S]*href="\/artikel\/was-ist-mutterschutz"[\s\S]*href="\/familienleistungen\/mutterschutz"/,
    );
  });

  it("leads back to the checklist with a breadcrumb instead of the back link", async () => {
    const html = await (await render("4")).text();

    expect(html).toMatch(/href="\/"[^>]*>\s*Startseite/);
    expect(html).toMatch(/href="\/konfigurator\/ergebnis"[^>]*>\s*Eltern werden/);
    expect(html).not.toContain("data-konfigurator-back");
  });

  it("answers 404 for unknown steps, and for those not published in the CMS", async () => {
    expect((await render("21")).status).toBe(404);
    expect((await render("gibtsnicht")).status).toBe(404);

    mockStrapi([]);
    expect((await render("8")).status).toBe(404);
  });

  it("still shows when and where if the CMS is not reachable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockStrapi([], 500);
    const response = await render("4");
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain("Empfehlung: so schnell wie möglich");
    expect(html).toContain("Weitere Informationen können gerade nicht geladen werden.");
  });
});
