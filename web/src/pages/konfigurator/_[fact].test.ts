import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import FactPage from "./[fact].astro";

async function render(path: string, params: { fact: string }) {
  const container = await AstroContainer.create();
  return container.renderToResponse(FactPage, {
    params,
    request: new Request(`http://localhost${path}`),
  });
}

describe("Konfigurator question page", () => {
  it("renders the question as KERN radio group with progress, sending to the next question", async () => {
    const html = await (await render("/konfigurator/rolle", { fact: "rolle" })).text();

    expect(html).toContain('<progress id="kern-progress" max="7" value="1">');
    expect(html).toContain("Frage 1 von 7");
    expect(html).toMatch(/<h1 class="kern-heading-large"[^>]*>Wer sind Sie für das Kind\?<\/h1>/);
    expect(html).toMatch(/<form method="get" action="\/konfigurator\/erwerbsart">/);
    expect(html.match(/class="kern-form-check__radio"/g)).toHaveLength(2);
    expect(html).toContain('href="/konfigurator"');
  });

  it("keeps earlier answers and sends the last question to the result page", async () => {
    const response = await render("/konfigurator/einkommen?arbeitszeit=gar-nicht", {
      fact: "einkommen",
    });
    const html = await response.text();

    expect(html).toMatch(/<form method="get" action="\/konfigurator\/ergebnis">/);
    expect(html).toMatch(/<input type="hidden" name="arbeitszeit" value="gar-nicht"/);
    expect(html).toContain('href="/konfigurator/arbeitszeit?arbeitszeit=gar-nicht"');
  });

  it("preselects the given answer when going back", async () => {
    const html = await (
      await render("/konfigurator/rolle?rolle=anderer-elternteil", { fact: "rolle" })
    ).text();

    expect(html).toMatch(/value="anderer-elternteil"[^>]*checked/);
  });

  it("answers unknown questions with 404", async () => {
    const response = await render("/konfigurator/gibtsnicht", { fact: "gibtsnicht" });

    expect(response.status).toBe(404);
  });
});
