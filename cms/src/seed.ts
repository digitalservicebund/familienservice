/**
 * Creates the contents from cms/seed/ that Strapi does not have yet. Runs on every start (bootstrap
 * in src/index.ts). Existing entries stay untouched, so changes made in Strapi are never overwritten.
 * Errors are only logged, so Strapi still starts if something goes wrong.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Core } from "@strapi/strapi";

/** The parts of a Markdown text that start with a heading of the given level ("#" or "##"). */
export function splitByHeading(markdown: string, level: string) {
  return markdown
    .split(new RegExp(`^${level} `, "m"))
    .slice(1)
    .map((section) => {
      const [heading, ...lines] = section.split("\n");
      return { heading: heading.trim(), text: lines.join("\n").trim() };
    });
}

/** "# <name>", then the sections "## Einleitung", "## Wann", "## Wo" and "## Unterlagen", if any. */
export function parseDetailseite(schluessel: string, markdown: string) {
  const [{ heading: name, text: content }] = splitByHeading(markdown, "#");
  const sections = Object.fromEntries(
    splitByHeading(content, "##").map(({ heading, text }) => [heading, text]),
  );
  return {
    name,
    schluessel,
    einleitung: sections.Einleitung,
    wann: sections.Wann,
    wo: sections.Wo,
    unterlagen: sections.Unterlagen,
  };
}

type Contents = {
  /** For the log, e.g. "Checklisten-Detailseiten" */
  name: string;
  /** Holds one Markdown file or one folder per entry, named by its key (e.g. the slug) */
  folder: string;
  find: (key: string) => Promise<unknown>;
  /** Reads the entry from its file or folder and creates it */
  create: (key: string, path: string) => Promise<unknown>;
};

async function createMissing(strapi: Core.Strapi, { name, folder, find, create }: Contents) {
  const entries = await readdir(folder).catch((error) => {
    strapi.log.error(`Seed failed: ${error}`);
    return [];
  });
  const visible = entries
    .filter((entry) => !entry.startsWith("."))
    .sort((first, second) => first.localeCompare(second));

  let created = 0;

  for (const entry of visible) {
    const key = entry.replace(/\.md$/, "");
    try {
      if (await find(key)) continue;
      await create(key, join(folder, entry));
      created++;
    } catch (error) {
      strapi.log.error(`Seed: ${name}: ${key} not created: ${error}`);
    }
  }

  strapi.log.info(`Seed: ${created} of ${visible.length} ${name} created`);
}

export async function seed(strapi: Core.Strapi, seedFolder = join(strapi.dirs.app.root, "seed")) {
  const detailseiten = strapi.documents("api::checklisten-detailseite.checklisten-detailseite");
  await createMissing(strapi, {
    name: "Checklisten-Detailseiten",
    folder: join(seedFolder, "checklisten-detailseiten"),
    find: (schluessel) => detailseiten.findFirst({ filters: { schluessel } }),
    create: async (schluessel, path) => {
      const data = parseDetailseite(schluessel, await readFile(path, "utf8"));
      // Without a text yet, it is a draft for the editors to fill in
      return detailseiten.create({ data, status: data.einleitung ? "published" : "draft" });
    },
  });
}
