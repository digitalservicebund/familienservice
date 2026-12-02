// @ts-check
import node from "@astrojs/node";
import { defineConfig } from "astro/config";

// https://astro.build/config
// Server-side rendering: pages fetch their content from the Strapi CMS on every request.
// The standalone Node server listens on HOST/PORT (set in web/Dockerfile).
export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
});
