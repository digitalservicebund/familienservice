/**
 * Creates the Familienleistungen from cms/seed/familienleistungen/ that Strapi does not have yet,
 * published. Runs on every start (bootstrap in src/index.ts). Entries with the same slug stay
 * untouched, so changes made in Strapi are never overwritten.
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

/**
 * main.md: "# <name>", then "## Kurzbeschreibung" and "## Beschreibung".
 * faq.md: one "# <Frage>" heading per question, the answer below it.
 */
export function parseFamilienleistung(slug: string, main: string, faq: string) {
  const [{ heading: name, text: content }] = splitByHeading(main, "#");
  const sections = Object.fromEntries(
    splitByHeading(content, "##").map(({ heading, text }) => [heading, text]),
  );
  return {
    name,
    slug,
    kurzbeschreibung: sections.Kurzbeschreibung,
    beschreibung: sections.Beschreibung,
    FAQ: splitByHeading(faq, "#").map(({ heading, text }) => ({ frage: heading, antwort: text })),
  };
}

async function readSlugs(folder: string) {
  const entries = await readdir(folder, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort((first, second) => first.localeCompare(second));
}

export async function seed(
  strapi: Core.Strapi,
  seedFolder = join(strapi.dirs.app.root, "seed", "familienleistungen"),
) {
  const familienleistungen = strapi.documents("api::familienleistung.familienleistung");
  const slugs = await readSlugs(seedFolder).catch((error) => {
    strapi.log.error(`Seed failed: ${error}`);
    return [];
  });

  let created = 0;

  for (const slug of slugs) {
    try {
      if (await familienleistungen.findFirst({ filters: { slug } })) continue;
      const [main, faq] = await Promise.all([
        readFile(join(seedFolder, slug, "main.md"), "utf8"),
        readFile(join(seedFolder, slug, "faq.md"), "utf8"),
      ]);

      await familienleistungen.create({
        data: parseFamilienleistung(slug, main, faq),
        status: "published",
      });
      created++;
    } catch (error) {
      strapi.log.error(`Seed: Familienleistung ${slug} not created: ${error}`);
    }
  }

  strapi.log.info(`Seed: ${created} of ${slugs.length} Familienleistungen created`);
}
