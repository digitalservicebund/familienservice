import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Core } from "@strapi/strapi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { parseDetailseite, seed, splitByHeading } from "./seed";

const detailseitenFolder = join(__dirname, "../seed/checklisten-detailseiten");

type CreateParams = { data: ReturnType<typeof parseDetailseite>; status: string };

function fakeStrapi(existing: string[] = []) {
  const create = vi.fn(async (_params: CreateParams) => ({}));
  const strapi = {
    log: { info: vi.fn(), error: vi.fn() },
    documents: () => ({
      findFirst: async ({ filters }: { filters: { schluessel: string } }) =>
        existing.includes(filters.schluessel) ? filters : null,
      create,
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

describe("seed", () => {
  let seedFolder: string;

  beforeEach(async () => {
    seedFolder = await mkdtemp(join(tmpdir(), "seed-"));
    const folder = join(seedFolder, "checklisten-detailseiten");
    await mkdir(folder);
    await writeFile(join(folder, "mit-text.md"), "# Mit Text\n\n## Einleitung\n\nText\n");
    await writeFile(join(folder, "ohne-text.md"), "# Ohne Text\n");
    await writeFile(join(folder, ".DS_Store"), "");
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
});
