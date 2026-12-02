import type { APIRoute } from "astro";

// Used by the Kubernetes readiness probe. Does not check the CMS, so the web app stays ready
// (and the start page reachable) while the CMS is down.
export const GET: APIRoute = () =>
  new Response("ok\n", { headers: { "Content-Type": "text/plain" } });
