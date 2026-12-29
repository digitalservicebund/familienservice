import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Core } from "@strapi/strapi";
import { describe, expect, it, vi } from "vitest";

import { parseFamilienleistung, seed, splitByHeading } from "./seed";

const seedFolder = join(__dirname, "../seed/familienleistungen");

type CreateParams = {
  data: ReturnType<typeof parseFamilienleistung>;
  status: string;
};

function fakeStrapi(existingSlugs: string[]) {
  const create = vi.fn(async (_uid: string, _params: CreateParams) => ({}));
  const strapi = {
    log: { info: vi.fn(), error: vi.fn() },
    documents: (uid: string) => ({
      findFirst: async ({ filters }: { filters: { slug: string } }) =>
        existingSlugs.includes(filters.slug) ? { slug: filters.slug } : null,
      create: (params: CreateParams) => create(uid, params),
    }),
  };
  return { strapi: strapi as unknown as Core.Strapi, create, log: strapi.log };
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

describe("parseFamilienleistung", () => {
  it("reads name, Kurzbeschreibung and Beschreibung from main.md and the FAQ from faq.md", () => {
    const main = [
      "# Elterngeld",
      "## Kurzbeschreibung",
      "Geld für Eltern.",
      "## Beschreibung",
      "Das Elterngeld ist **steuerfrei**.\n\n- Punkt",
    ].join("\n\n");
    const faq =
      "# Kann ich Elterngeld bekommen?\n\nJa, wenn …\n\n# Wie viel?\n\nKommt darauf an.\n";

    expect(parseFamilienleistung("elterngeld", main, faq)).toEqual({
      name: "Elterngeld",
      slug: "elterngeld",
      kurzbeschreibung: "Geld für Eltern.",
      beschreibung: "Das Elterngeld ist **steuerfrei**.\n\n- Punkt",
      FAQ: [
        { frage: "Kann ich Elterngeld bekommen?", antwort: "Ja, wenn …" },
        { frage: "Wie viel?", antwort: "Kommt darauf an." },
      ],
    });
  });
});

describe("seed", () => {
  it("creates the missing Familienleistungen published and keeps existing ones", async () => {
    const { strapi, create } = fakeStrapi(["elterngeld"]);
    await seed(strapi, seedFolder);

    const familienleistungen = create.mock.calls.map(([uid, params]) => ({ uid, ...params }));

    expect(familienleistungen.map(({ data }) => data.slug)).toEqual([
      "elternzeit",
      "mutterschaftsgeld",
      "mutterschutz",
    ]);
    expect(familienleistungen[0]).toMatchObject({
      uid: "api::familienleistung.familienleistung",
      data: { name: "Elternzeit", kurzbeschreibung: expect.stringContaining("unbezahlte Auszeit") },
      status: "published",
    });
    expect(familienleistungen[0].data.FAQ[0].frage).toBe("Wer kann Elternzeit nehmen?");
  });

  it("logs a Familienleistung that cannot be created and creates the others", async () => {
    const { strapi, create, log } = fakeStrapi([]);
    create.mockImplementation(async (_uid, params) => {
      if (params.data.slug === "elternzeit") throw new Error("This attribute must be unique");
      return {};
    });
    await seed(strapi, seedFolder);

    expect(log.error).toHaveBeenCalledWith(
      "Seed: Familienleistung elternzeit not created: Error: This attribute must be unique",
    );
    expect(log.info).toHaveBeenCalledWith("Seed: 3 of 4 Familienleistungen created");
  });

  it("logs a missing seed folder instead of failing, so Strapi still starts", async () => {
    const { strapi, log } = fakeStrapi([]);
    await seed(strapi, join(seedFolder, "gibtsnicht"));

    expect(log.error).toHaveBeenCalledWith(expect.stringMatching(/^Seed failed: Error: ENOENT/));
  });

  it("only takes visible folders, so .DS_Store or hidden folders next to them are ignored", async () => {
    const folder = await mkdtemp(join(tmpdir(), "seed-"));
    await mkdir(join(folder, "beispiel"));
    await mkdir(join(folder, ".versteckt"));
    await writeFile(join(folder, "beispiel", "main.md"), "# Beispiel\n");
    await writeFile(join(folder, "beispiel", "faq.md"), "");
    await writeFile(join(folder, ".DS_Store"), "");
    const { strapi, create, log } = fakeStrapi([]);
    await seed(strapi, folder);
    await rm(folder, { recursive: true });

    expect(create.mock.calls.map(([, params]) => params.data.slug)).toEqual(["beispiel"]);
    expect(log.error).not.toHaveBeenCalled();
  });
});

describe("seed files", () => {
  it("have main.md with all fields and faq.md with questions and answers", async () => {
    const folders = (await readdir(seedFolder, { withFileTypes: true })).filter(
      (entry) => entry.isDirectory() && !entry.name.startsWith("."),
    );
    for (const { name: slug } of folders) {
      const familienleistung = parseFamilienleistung(
        slug,
        await readFile(join(seedFolder, slug, "main.md"), "utf8"),
        await readFile(join(seedFolder, slug, "faq.md"), "utf8"),
      );

      expect(familienleistung.name, slug).toBeTruthy();
      expect(familienleistung.kurzbeschreibung, slug).toBeTruthy();
      expect(familienleistung.beschreibung, slug).toBeTruthy();
      expect(familienleistung.FAQ, slug).not.toHaveLength(0);
      for (const { frage, antwort } of familienleistung.FAQ)
        expect(frage && antwort, slug).toBeTruthy();
    }
  });
});
