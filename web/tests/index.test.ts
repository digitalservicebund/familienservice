import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, describe, expect, it, vi } from "vitest";

import IndexPage from "../src/pages/index.astro";
import { mockStrapi } from "./strapi-mock";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function render() {
  const container = await AstroContainer.create();
  return container.renderToString(IndexPage);
}

describe("index page", () => {
  it("renders the Familienleistungen heading as an x-large KERN heading", async () => {
    mockStrapi([]);
    expect(await render()).toContain('<h1 class="kern-heading-x-large">Familienleistungen</h1>');
  });

  it("renders the layout with the KERN header bar", async () => {
    mockStrapi([]);
    const html = await render();

    expect(html).toContain('<html lang="de">');
    expect(html).toContain('<div class="kern-kopfzeile">');
    expect(html).toContain("Offizielle Website – Bundesrepublik Deutschland");
  });

  it("lists every Familienleistung from the CMS as a KERN link list", async () => {
    mockStrapi([
      { name: "Elterngeld", slug: "elterngeld" },
      { name: "Elternzeit", slug: "elternzeit" },
    ]);
    const html = await render();

    expect(html).toMatch(/<ul class="kern-list"[^>]*>/);
    for (const [name, slug] of [
      ["Elterngeld", "elterngeld"],
      ["Elternzeit", "elternzeit"],
    ]) {
      expect(html).toMatch(
        new RegExp(
          `<li[^>]*><a class="kern-link" href="/familienleistungen/${slug}">` +
            `<span class="kern-icon kern-icon--arrow-forward" aria-hidden="true"></span>\\s*${name}\\s*</a></li>`,
        ),
      );
    }
  });

  it("stays usable when the CMS is not reachable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockStrapi([], 500);

    expect(await render()).toContain("Die Familienleistungen können gerade nicht geladen werden.");
  });
});
