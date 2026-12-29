import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, describe, expect, it, vi } from "vitest";

import ArtikelPage from "./[slug].astro";

const artikel = {
  titel: "Was ist Elternzeit?",
  slug: "was-ist-elternzeit",
  inhalt: "Eine Auszeit.\n\n## Wer kann Elternzeit nehmen?\n\nEltern.\n\n> Früh anmelden",
};

function mockCms(artikels: unknown[], familienleistungen: unknown[]) {
  const fetchMock = vi.fn(async (url: URL) =>
    Response.json({ data: url.pathname === "/api/artikels" ? artikels : familienleistungen }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function render(slug: string) {
  const container = await AstroContainer.create();
  return container.renderToResponse(ArtikelPage, { params: { slug } });
}

describe("Artikel page", () => {
  it("shows the Artikel with its sections one level below the title, and tips", async () => {
    const fetchMock = mockCms([artikel], []);
    const response = await render("was-ist-elternzeit");
    const html = await response.text();

    expect(fetchMock.mock.calls[0][0].searchParams.get("filters[slug][$eq]")).toBe(
      "was-ist-elternzeit",
    );
    expect(response.status).toBe(200);
    expect(html).toContain('<h1 class="kern-heading-x-large">Was ist Elternzeit?</h1>');
    expect(html).toContain('<h2 class="kern-heading-large">Wer kann Elternzeit nehmen?</h2>');
    expect(html).toMatch(/<div class="tip">[\s\S]*Früh anmelden/);
  });

  it("leads back to every Familienleistung that lists the Artikel", async () => {
    mockCms(
      [artikel],
      [
        { name: "Elterngeld", slug: "elterngeld" },
        { name: "Elternzeit", slug: "elternzeit" },
      ],
    );
    const html = await (await render("was-ist-elternzeit")).text();

    expect(html).toContain('href="/familienleistungen/elterngeld"');
    expect(html).toContain('href="/familienleistungen/elternzeit"');
  });

  it("answers 404 for an unknown slug", async () => {
    mockCms([], []);
    const response = await render("gibt-es-nicht");

    expect(response.status).toBe(404);
    expect(await response.text()).toContain("Diesen Artikel gibt es nicht");
  });
});
