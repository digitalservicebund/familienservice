import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import StartPage from "./index.astro";

async function render(path: string) {
  const container = await AstroContainer.create();
  return container.renderToResponse(StartPage, {
    request: new Request(`http://localhost${path}`),
  });
}

describe("Konfigurator start page", () => {
  it("leads to the first question or skips to the result", async () => {
    const html = await (await render("/konfigurator")).text();

    expect(html).toContain("Eltern werden");
    expect(html).toContain('href="/konfigurator/kind_geboren"');
    expect(html).toContain('href="/konfigurator/ergebnis"');
    expect(html).toContain("Das ist ein Prototyp.");
  });

  it("asks to turn on JavaScript, as the answers are only processed in the browser", async () => {
    const html = await (await render("/konfigurator")).text();

    expect(html).toMatch(/<noscript>[\s\S]*Bitte aktivieren Sie JavaScript/);
  });
});
