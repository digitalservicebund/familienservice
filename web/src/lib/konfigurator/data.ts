import type { FamilienleistungKurz } from "../strapi";

export const familienleistungen = [
  { name: "Elterngeld", slug: "elterngeld" },
  { name: "Elternzeit", slug: "elternzeit" },
  { name: "Mutterschutz", slug: "mutterschutz" },
  { name: "Mutterschaftsgeld", slug: "mutterschaftsgeld" },
] as const satisfies readonly FamilienleistungKurz[];

export type FamilienleistungSlug = (typeof familienleistungen)[number]["slug"];
