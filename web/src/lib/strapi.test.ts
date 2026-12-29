import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { getDetailseite, getDetailseitenSchluessel, getFamilienleistungen } from "./strapi";
import { mockStrapi } from "./strapi-mock";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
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

describe("Checklisten-Detailseiten", () => {
  it("asks for the Schlüssel only", async () => {
    const fetchMock = mockStrapi([{ schluessel: "kindergeld-beantragen" }]);

    expect(await getDetailseitenSchluessel()).toEqual(["kindergeld-beantragen"]);
    const url = fetchMock.mock.calls[0][0];
    expect(url.pathname).toBe("/api/checklisten-detailseiten");
    expect(url.searchParams.get("fields[0]")).toBe("schluessel");
    expect(url.searchParams.get("pagination[pageSize]")).toBe("100");
  });

  it("asks for one by its Schlüssel, with the Familienleistung", async () => {
    const fetchMock = mockStrapi([]);

    expect(await getDetailseite("gibtsnicht")).toBeUndefined();
    const { searchParams } = fetchMock.mock.calls[0][0];
    expect(searchParams.get("filters[schluessel][$eq]")).toBe("gibtsnicht");
    expect(searchParams.get("populate[artikel][fields][1]")).toBe("slug");
    expect(searchParams.get("populate[familienleistungen][fields][1]")).toBe("slug");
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
