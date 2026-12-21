import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import ResultPage from "./ergebnis.astro";

async function render(path: string) {
  const container = await AstroContainer.create();
  return container.renderToResponse(ResultPage, {
    request: new Request(`http://localhost${path}`),
  });
}

describe("Konfigurator result page", () => {
  it("renders every answer, status and task for the browser to choose from", async () => {
    const html = await (await render("/konfigurator/ergebnis")).text();

    expect(html).toContain("Wenn Sie Eltern werden");
    expect(html).toMatch(/<div data-konfigurator-result hidden[ >]/);
    expect(html).toContain('data-answer="rolle=anderer-elternteil" hidden');
    expect(html).toMatch(/data-familienleistung="elterngeld"/);
    expect(html.match(/data-status="(met|open|unmet)" hidden/g)).toHaveLength(4 * 3);
    expect(html.match(/data-task-id="\d+"/g)).toHaveLength(16);
    expect(html).toContain('<h2 class="kern-heading-large">Vor der Geburt</h2>');
    expect(html).toContain('href="/konfigurator/rolle" data-konfigurator-reset');
  });

  it("renders the share dialog without any answers or link in it", async () => {
    const html = await (await render("/konfigurator/ergebnis")).text();

    expect(html).toMatch(/<dialog class="kern-dialog"[^>]*data-share-dialog/);
    expect(html).toContain("Checkliste teilen");
    expect(html).toMatch(/<input[^>]*id="share-link"[^>]*>/);
    expect(html).not.toMatch(/<input[^>]*value=/);
  });
});
