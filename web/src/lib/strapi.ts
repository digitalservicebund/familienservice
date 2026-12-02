import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Reads Familienleistungen from the Strapi REST API (cms/). Only published entries are returned.
 *
 * Every request sends the read-only API token STRAPI_API_TOKEN: the public role in Strapi has no
 * permissions, so nothing is readable without it (see cms/README.md). STRAPI_URL and the token are
 * read at runtime; STRAPI_URL defaults to the local CMS dev server.
 */

export type FaqEintrag = { frage: string; antwort: string };

export type FamilienleistungKurz = {
  name: string;
  slug: string;
};

export type Familienleistung = FamilienleistungKurz & {
  kurzbeschreibung: string | null;
  beschreibung: string | null;
  FAQ: FaqEintrag[];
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

  const response = await fetch(url, { headers: { Authorization: `Bearer ${strapiApiToken()}` } });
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

/** One Familienleistung with its FAQ, or undefined if there is none with this slug. */
export async function getFamilienleistung(slug: string): Promise<Familienleistung | undefined> {
  const [familienleistung] = await get<Familienleistung>("familienleistungen", {
    "filters[slug][$eq]": slug,
    "populate[0]": "FAQ",
  });
  return familienleistung;
}
