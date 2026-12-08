import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { renderMarkdown } from "../src/lib/markdown";
import { getFamilienleistungen } from "../src/lib/strapi";
import { mockStrapi } from "./strapi-mock";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("renderMarkdown", () => {
  it("renders Markdown and escapes raw HTML from the CMS", () => {
    expect(renderMarkdown("**fett** <script>alert(1)</script>")).toBe(
      '<p class="kern-body"><strong>fett</strong> &lt;script&gt;alert(1)&lt;/script&gt;</p>\n',
    );
  });

  it("adds the KERN classes to lists, links and tables", () => {
    const html = renderMarkdown(
      "- [Antrag](https://example.org)\n\n1. eins\n\n| Monat | Betrag |\n| --- | --- |\n| 1 | 300 Euro |",
    );

    expect(html).toContain('<ul class="kern-list kern-list--bullet">');
    expect(html).toContain('<a href="https://example.org" class="kern-link">Antrag</a>');
    expect(html).toContain('<ol class="kern-list kern-list--number">');
    expect(html).toContain(
      '<div class="kern-table-responsive" tabindex="0">\n<table class="kern-table">',
    );
    expect(html).toContain('<thead class="kern-table__head">');
    expect(html).toContain('<tr class="kern-table__row">');
    expect(html).toContain('<th scope="col" class="kern-table__header">Monat</th>');
    expect(html).toContain('<tbody class="kern-table__body">');
    expect(html).toContain('<td class="kern-table__cell">300 Euro</td>');
  });

  it("puts headings below the page heading, with KERN sizes up to <h4>", () => {
    expect(renderMarkdown("# Eins\n\n## Zwei\n\n### Drei\n\n#### Vier")).toBe(
      '<h2 class="kern-heading-large">Eins</h2>\n' +
        '<h3 class="kern-heading-medium">Zwei</h3>\n' +
        '<h4 class="kern-heading-small">Drei</h4>\n' +
        '<h4 class="kern-heading-small">Vier</h4>\n',
    );
    expect(renderMarkdown("# Eins", 3)).toBe('<h3 class="kern-heading-medium">Eins</h3>\n');
  });

  it("returns an empty string for empty fields", () => {
    expect(renderMarkdown(null)).toBe("");
    expect(renderMarkdown("")).toBe("");
  });
});

describe("getFamilienleistungen", () => {
  it("asks STRAPI_URL for name and slug only, sorted by name", async () => {
    vi.stubEnv("STRAPI_URL", "http://cms:1337");
    const fetchMock = mockStrapi([{ name: "Elterngeld", slug: "elterngeld" }]);

    expect(await getFamilienleistungen()).toEqual([{ name: "Elterngeld", slug: "elterngeld" }]);
    const url = fetchMock.mock.calls[0][0];
    expect(url.origin).toBe("http://cms:1337");
    expect(url.searchParams.get("fields[0]")).toBe("name");
    expect(url.searchParams.get("fields[1]")).toBe("slug");
    expect(url.searchParams.has("fields[2]")).toBe(false);
    expect(url.searchParams.get("sort")).toBe("name");
  });

  it("defaults to the local CMS", async () => {
    vi.stubEnv("STRAPI_URL", undefined);
    const fetchMock = mockStrapi([]);
    await getFamilienleistungen();
    expect(fetchMock.mock.calls[0][0].origin).toBe("http://localhost:1337");
  });

  it("fails on an error response", async () => {
    mockStrapi([], 500);
    await expect(getFamilienleistungen()).rejects.toThrow("Strapi: 500");
  });
});

describe("Strapi API token", () => {
  it("sends STRAPI_API_TOKEN as bearer token", async () => {
    vi.stubEnv("STRAPI_API_TOKEN", "local-token");
    const fetchMock = mockStrapi([]);
    await getFamilienleistungen();
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ Authorization: "Bearer local-token" });
  });

  it("does not ask Strapi without a token", async () => {
    vi.stubEnv("STRAPI_API_TOKEN", undefined);
    const fetchMock = mockStrapi([]);
    await expect(getFamilienleistungen()).rejects.toThrow("STRAPI_API_TOKEN is not set");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reads the token from the mounted file in the cluster", async () => {
    const directory = await mkdtemp(join(tmpdir(), "strapi-token-"));
    try {
      await writeFile(join(directory, "STRAPI_API_TOKEN"), "cluster-token\n");
      vi.stubEnv("KUBERNETES_SERVICE_HOST", "10.0.0.1");
      vi.stubEnv("SECRETS_FILE_PATH", directory);
      const fetchMock = mockStrapi([]);
      await getFamilienleistungen();
      expect(fetchMock.mock.calls[0][1]?.headers).toEqual({
        Authorization: "Bearer cluster-token",
      });
    } finally {
      await rm(directory, { recursive: true });
    }
  });
});
