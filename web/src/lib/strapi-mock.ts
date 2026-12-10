import { vi } from "vitest";

/** Replaces fetch: answers every Strapi request with `{ data }`, or with the given HTTP status. */
export function mockStrapi(data: unknown[], status = 200) {
  const fetchMock = vi.fn(async (_url: URL, _init?: RequestInit) =>
    status === 200
      ? Response.json({ data })
      : new Response(null, { status, statusText: "Internal Server Error" }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
