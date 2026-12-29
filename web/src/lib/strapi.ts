import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Reads Familienleistungen, Artikel and the Checklisten-Detailseiten from the Strapi REST API (cms/).
 * Only published entries are returned.
 *
 * Every request sends the read-only API token STRAPI_API_TOKEN: the Strapi REST API is only usable
 * with an API token (see cms/README.md).
 */

export type FaqEintrag = { frage: string; antwort: string };

export type FamilienleistungKurz = {
  name: string;
  slug: string;
};

export type ArtikelKurz = { titel: string; slug: string };

/** `inhalt` is Markdown */
export type Artikel = ArtikelKurz & { inhalt: string | null };

export type Artikelgruppe = { titel: string; artikel: ArtikelKurz[] };

export type Familienleistung = FamilienleistungKurz & {
  kurzbeschreibung: string | null;
  beschreibung: string | null;
  FAQ: FaqEintrag[];
  artikelgruppen: Artikelgruppe[];
};

/** The texts of a checklist step's detail page, as Markdown */
export type Detailseite = {
  einleitung: string | null;
  wann: string | null;
  wo: string | null;
  unterlagen: string | null;
  artikel: ArtikelKurz[];
  familienleistungen: FamilienleistungKurz[];
};

function strapiUrl(): string {
  return process.env.STRAPI_URL || "http://localhost:1337";
}

/**
 * Same convention as getSecret in the CMS: in the cluster the token is the mounted file
 * ${SECRETS_FILE_PATH}/STRAPI_API_TOKEN, locally the env var
 * STRAPI_API_TOKEN, which `op run` resolves from web/.env.
 */
function strapiApiToken(): string {
  if (process.env.KUBERNETES_SERVICE_HOST) {
    const directory = process.env.SECRETS_FILE_PATH;
    if (!directory) throw new Error("Strapi: SECRETS_FILE_PATH is not set");
    return readFileSync(join(directory, "STRAPI_API_TOKEN"), "utf8").trim();
  }

  const token = process.env.STRAPI_API_TOKEN;
  if (!token) throw new Error("Strapi: STRAPI_API_TOKEN is not set");
  return token;
}

async function get<T>(path: string, params: Record<string, string>): Promise<T[]> {
  const url = new URL(`/api/${path}`, strapiUrl());
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${strapiApiToken()}` },
    // Pages that work without the CMS must not wait for it forever
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Strapi: ${response.status} ${response.statusText} for ${url}`);
  const body = (await response.json()) as { data: T[] };
  return body.data;
}

/** All Familienleistungen for overviews (name and slug), sorted by name. */
export function getFamilienleistungen(): Promise<FamilienleistungKurz[]> {
  return get<FamilienleistungKurz>("familienleistungen", {
    "fields[0]": "name",
    "fields[1]": "slug",
    sort: "name",
    "pagination[pageSize]": "100",
  });
}

/** One Familienleistung with its FAQ and Artikel, or undefined if there is none with this slug. */
export async function getFamilienleistung(slug: string): Promise<Familienleistung | undefined> {
  const [familienleistung] = await get<Familienleistung>("familienleistungen", {
    "filters[slug][$eq]": slug,
    "populate[FAQ]": "true",
    "populate[artikelgruppen][populate][artikel][fields][0]": "titel",
    "populate[artikelgruppen][populate][artikel][fields][1]": "slug",
  });
  return familienleistung;
}

/** One Artikel, or undefined if there is none with this slug. */
export async function getArtikel(slug: string): Promise<Artikel | undefined> {
  const [artikel] = await get<Artikel>("artikels", {
    "filters[slug][$eq]": slug,
    "fields[0]": "titel",
    "fields[1]": "slug",
    "fields[2]": "inhalt",
  });
  return artikel;
}

/** The Familienleistungen that list this Artikel in one of their groups, sorted by name. */
export function getFamilienleistungenWithArtikel(slug: string): Promise<FamilienleistungKurz[]> {
  return get<FamilienleistungKurz>("familienleistungen", {
    "filters[artikelgruppen][artikel][slug][$eq]": slug,
    "fields[0]": "name",
    "fields[1]": "slug",
    sort: "name",
  });
}

/** The Schlüssel of all published Checklisten-Detailseiten, see Task.content. */
export async function getDetailseitenSchluessel(): Promise<string[]> {
  const detailseiten = await get<{ schluessel: string }>("checklisten-detailseiten", {
    "fields[0]": "schluessel",
    "pagination[pageSize]": "100",
  });
  return detailseiten.map(({ schluessel }) => schluessel);
}

/** One Checklisten-Detailseite, or undefined if none with this Schlüssel is published. */
export async function getDetailseite(schluessel: string): Promise<Detailseite | undefined> {
  const [detailseite] = await get<Detailseite>("checklisten-detailseiten", {
    "filters[schluessel][$eq]": schluessel,
    "populate[artikel][fields][0]": "titel",
    "populate[artikel][fields][1]": "slug",
    "populate[familienleistungen][fields][0]": "name",
    "populate[familienleistungen][fields][1]": "slug",
  });
  return detailseite;
}
