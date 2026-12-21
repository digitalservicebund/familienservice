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
  it("renders the question as KERN radio group with progress, leading to the next question", async () => {
    const html = await (await render("/konfigurator/rolle", { fact: "rolle" })).text();

    expect(html).toContain('<progress id="kern-progress" max="7" value="1">');
    expect(html).toContain("Frage 1 von 7");
    expect(html).toMatch(/<h1 class="kern-heading-large"[^>]*>Wer sind Sie für das Kind\?<\/h1>/);
    expect(html).toMatch(
      /<form action="\/konfigurator\/erwerbsart" data-konfigurator-fact="rolle" hidden>/,
    );
    expect(html.match(/class="kern-form-check__radio"/g)).toHaveLength(2);
    expect(html).toContain('href="/konfigurator"');
  });

  it("sends the last question to the result page", async () => {
    const html = await (await render("/konfigurator/einkommen", { fact: "einkommen" })).text();

    expect(html).toMatch(/<form action="\/konfigurator\/ergebnis"/);
    expect(html).toContain('href="/konfigurator/arbeitszeit"');
  });

  it("ignores answers in the URL: the server never sees nor renders them", async () => {
    const html = await (
      await render("/konfigurator/rolle?rolle=anderer-elternteil", { fact: "rolle" })
    ).text();

    expect(html).not.toMatch(/checked/);
    expect(html).not.toContain('type="hidden"');
  });

  it("answers unknown questions with 404", async () => {
    const response = await render("/konfigurator/gibtsnicht", { fact: "gibtsnicht" });

    expect(response.status).toBe(404);
  });
});
