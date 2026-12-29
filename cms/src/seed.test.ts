import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Core } from "@strapi/strapi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  parseArtikel,
  parseDetailseite,
  parseFamilienleistung,
  seed,
  splitByHeading,
} from "./seed";

const detailseitenFolder = join(__dirname, "../seed/checklisten-detailseiten");
const artikelFolder = join(__dirname, "../seed/artikel");
const familienleistungenFolder = join(__dirname, "../seed/familienleistungen");

type CreateParams = { data: ReturnType<typeof parseDetailseite>; status: string };

function fakeStrapi(existing: string[] = []) {
  const create = vi.fn(async (_params: CreateParams) => ({}));
  const createFamilienleistung = vi.fn(async (_params: unknown) => ({}));
  // Remembers the created Artikel, so the Familienleistungen can link them
  const artikel: string[] = [];
  const contentTypes: Record<string, unknown> = {
    "api::checklisten-detailseite.checklisten-detailseite": {
      findFirst: async ({ filters }: { filters: { schluessel: string } }) =>
        existing.includes(filters.schluessel) ? filters : null,
      create,
    },
    "api::artikel.artikel": {
      findFirst: async ({ filters }: { filters: { slug: string } }) =>
        artikel.includes(filters.slug) ? { documentId: `id-${filters.slug}` } : null,
      create: async ({ data }: { data: { slug: string } }) => artikel.push(data.slug),
    },
    "api::familienleistung.familienleistung": {
      findFirst: async () => null,
      create: createFamilienleistung,
    },
  };
  const strapi = {
    log: { info: vi.fn(), error: vi.fn() },
    documents: (uid: string) => contentTypes[uid],
  };
  return {
    strapi: strapi as unknown as Core.Strapi,
    create,
    createFamilienleistung,
    log: strapi.log,
  };
}

describe("splitByHeading", () => {
  it("splits at the headings of the given level only", () => {
    const markdown = "# Eins\n\nText\n\n### Unter\n\nMehr\n## Zwei\n# Drei\n\nLetzter";

    expect(splitByHeading(markdown, "#")).toEqual([
      { heading: "Eins", text: "Text\n\n### Unter\n\nMehr\n## Zwei" },
      { heading: "Drei", text: "Letzter" },
    ]);
    expect(splitByHeading(markdown, "##")).toEqual([
      { heading: "Zwei", text: "# Drei\n\nLetzter" },
    ]);
  });
});

describe("parseDetailseite", () => {
  it("reads the name and the sections, with everything below their heading", () => {
    const markdown =
      "# Kindergeld beantragen\n\n## Einleitung\n\nText\n\n> Ein Tipp\n\n## Wann\n\nBald\n\n### Mehr\n\n- Punkt\n";

    expect(parseDetailseite("kindergeld", markdown)).toEqual({
      name: "Kindergeld beantragen",
      schluessel: "kindergeld",
      einleitung: "Text\n\n> Ein Tipp",
      wann: "Bald\n\n### Mehr\n\n- Punkt",
      wo: undefined,
      unterlagen: undefined,
    });
  });
});

describe("parseArtikel", () => {
  it("reads title, source and the text with its sections", () => {
    const markdown =
      "# Was ist Elternzeit?\n\nQuelle: https://example.org/a--1\n\nText\n\n## Wer?\n\nSie\n";

    expect(parseArtikel("was", markdown)).toEqual({
      titel: "Was ist Elternzeit?",
      slug: "was",
      quelle: "https://example.org/a--1",
      inhalt: "Text\n\n## Wer?\n\nSie",
    });
  });

  it("rejects a file without title or source", () => {
    expect(() => parseArtikel("was", "# Titel\n\nText")).toThrow("Expected");
  });
});

describe("parseFamilienleistung", () => {
  it("reads the groups with the slugs of their Artikel in order", () => {
    const markdown =
      "# Elternzeit\n\n## Wissen\n\n- [B (neu)?](../artikel/b.md)\n- [A?](../artikel/a.md)\n\n## Arbeit\n\n- [C?](../artikel/c.md)\n";

    expect(parseFamilienleistung("elternzeit", markdown)).toEqual({
      name: "Elternzeit",
      slug: "elternzeit",
      artikelgruppen: [
        { titel: "Wissen", artikel: ["b", "a"] },
        { titel: "Arbeit", artikel: ["c"] },
      ],
    });
  });
});

describe("seed", () => {
  let seedFolder: string;

  beforeEach(async () => {
    seedFolder = await mkdtemp(join(tmpdir(), "seed-"));
    const folder = join(seedFolder, "checklisten-detailseiten");
    await mkdir(folder);
    await writeFile(join(folder, "mit-text.md"), "# Mit Text\n\n## Einleitung\n\nText\n");
    await writeFile(join(folder, "ohne-text.md"), "# Ohne Text\n");
    await writeFile(join(folder, ".DS_Store"), "");
    await mkdir(join(seedFolder, "artikel"));
    await writeFile(
      join(seedFolder, "artikel/a.md"),
      "# A?\n\nQuelle: https://example.org\n\nText",
    );
    await mkdir(join(seedFolder, "familienleistungen"));
    await writeFile(
      join(seedFolder, "familienleistungen/elternzeit.md"),
      "# Elternzeit\n\n## Wissen\n\n- [A?](../artikel/a.md)\n",
    );
  });

  afterEach(async () => {
    await rm(seedFolder, { recursive: true });
  });

  it("publishes those with a text and creates the others as drafts", async () => {
    const { strapi, create, log } = fakeStrapi();
    await seed(strapi, seedFolder);

    const created = create.mock.calls.map(([{ data, status }]) => [data.schluessel, status]);
    expect(Object.fromEntries(created)).toEqual({ "mit-text": "published", "ohne-text": "draft" });
    expect(log.info).toHaveBeenCalledWith("Seed: 2 of 2 Checklisten-Detailseiten created");
  });

  it("keeps existing ones", async () => {
    const { strapi, create } = fakeStrapi(["mit-text"]);
    await seed(strapi, seedFolder);

    expect(create.mock.calls.map(([{ data }]) => data.schluessel)).toEqual(["ohne-text"]);
  });

  it("logs one that cannot be created and creates the others", async () => {
    const { strapi, create, log } = fakeStrapi();
    create.mockImplementation(async ({ data }) => {
      if (data.schluessel === "mit-text") throw new Error("Invalid");
      return {};
    });
    await seed(strapi, seedFolder);

    expect(log.error).toHaveBeenCalledWith(
      "Seed: Checklisten-Detailseiten: mit-text not created: Error: Invalid",
    );
    expect(log.info).toHaveBeenCalledWith("Seed: 1 of 2 Checklisten-Detailseiten created");
  });

  it("creates the Artikel first and links them in the Familienleistung", async () => {
    const { strapi, createFamilienleistung } = fakeStrapi();
    await seed(strapi, seedFolder);

    expect(createFamilienleistung).toHaveBeenCalledWith({
      data: {
        name: "Elternzeit",
        slug: "elternzeit",
        artikelgruppen: [{ titel: "Wissen", artikel: ["id-a"] }],
      },
      status: "published",
    });
  });

  it("does not create a Familienleistung if one of its Artikel is missing", async () => {
    await rm(join(seedFolder, "artikel/a.md"));
    const { strapi, createFamilienleistung, log } = fakeStrapi();
    await seed(strapi, seedFolder);

    expect(createFamilienleistung).not.toHaveBeenCalled();
    expect(log.error).toHaveBeenCalledWith(
      "Seed: Familienleistungen: elternzeit not created: Error: Artikel a is missing",
    );
  });

  it("logs a missing seed folder instead of failing, so Strapi still starts", async () => {
    const { strapi, log } = fakeStrapi();
    await seed(strapi, join(seedFolder, "gibtsnicht"));

    expect(log.error).toHaveBeenCalledWith(expect.stringMatching(/^Seed failed: Error: ENOENT/));
  });
});

describe("seed files", () => {
  it("have a name and only known sections, all with a text", async () => {
    for (const file of await readdir(detailseitenFolder)) {
      const markdown = await readFile(join(detailseitenFolder, file), "utf8");
      const { name, schluessel, ...sections } = parseDetailseite(file, markdown);
      const texts = Object.values(sections).filter((text) => text !== undefined);

      expect(name, schluessel).toBeTruthy();
      expect(texts, schluessel).toHaveLength(markdown.match(/^## /gm)?.length ?? 0);
      for (const text of texts) expect(text, schluessel).toBeTruthy();
    }
  });

  it("list every Artikel in a Familienleistung, and link only existing ones", async () => {
    const files = await readdir(artikelFolder);
    const slugs = files.map((file) => file.replace(/\.md$/, ""));
    const listed: string[] = [];
    for (const file of await readdir(familienleistungenFolder)) {
      const markdown = await readFile(join(familienleistungenFolder, file), "utf8");
      const groups = parseFamilienleistung(file, markdown).artikelgruppen;
      const inFile = groups.flatMap(({ artikel }) => artikel);
      expect(inFile, file).toHaveLength(markdown.match(/^- /gm)?.length ?? 0);
      listed.push(...inFile);
    }
    expect([...new Set(listed)].sort()).toEqual([...slugs].sort());

    for (const slug of slugs) {
      const { titel, inhalt } = parseArtikel(
        slug,
        await readFile(join(artikelFolder, `${slug}.md`), "utf8"),
      );
      expect(inhalt, slug).toBeTruthy();
      // Strapi's limit for short texts
      expect(Math.max(titel.length, slug.length), slug).toBeLessThanOrEqual(255);
      for (const [, target] of inhalt.matchAll(/\]\(\/artikel\/([^)]+)\)/g)) {
        expect(slugs, slug).toContain(target);
      }
    }
  });
});
