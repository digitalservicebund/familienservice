import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import FragePage from "../src/pages/konfigurator/[frage].astro";
import ErgebnisPage from "../src/pages/konfigurator/ergebnis.astro";
import StartPage from "../src/pages/konfigurator/index.astro";

async function render(page: Parameters<AstroContainer["renderToResponse"]>[0], path: string, params = {}) {
  const container = await AstroContainer.create();
  return container.renderToResponse(page, { params, request: new Request(`http://localhost${path}`) });
}

describe("Konfigurator start page", () => {
  it("leads to the first question or skips to the result", async () => {
    const html = await (await render(StartPage, "/konfigurator")).text();

    expect(html).toContain("Eltern werden");
    expect(html).toContain('href="/konfigurator/erwerbstaetigkeit"');
    expect(html).toContain('href="/konfigurator/ergebnis"');
    expect(html).toContain("Das ist ein Prototyp.");
  });
});

describe("Konfigurator question page", () => {
  it("renders the question as KERN radio group with progress, sending to the next question", async () => {
    const html = await (
      await render(FragePage, "/konfigurator/erwerbstaetigkeit", { frage: "erwerbstaetigkeit" })
    ).text();

    expect(html).toContain('<progress id="kern-progress" max="2" value="1">');
    expect(html).toContain("Frage 1 von 2");
    expect(html).toContain('<h1 class="kern-heading-large">Sind Sie aktuell erwerbstätig?</h1>');
    expect(html).toMatch(/<form method="get" action="\/konfigurator\/familienstand">/);
    expect(html.match(/class="kern-form-check__radio"/g)).toHaveLength(3);
    expect(html).toContain('href="/konfigurator"');
  });

  it("keeps earlier answers and sends the last question to the result page", async () => {
    const response = await render(FragePage, "/konfigurator/familienstand?erwerbstaetigkeit=selbststaendig", {
      frage: "familienstand",
    });
    const html = await response.text();

    expect(html).toMatch(/<form method="get" action="\/konfigurator\/ergebnis">/);
    expect(html).toMatch(/<input type="hidden" name="erwerbstaetigkeit" value="selbststaendig"/);
    expect(html).toContain('href="/konfigurator/erwerbstaetigkeit?erwerbstaetigkeit=selbststaendig"');
  });

  it("preselects the given answer when going back", async () => {
    const html = await (
      await render(FragePage, "/konfigurator/erwerbstaetigkeit?erwerbstaetigkeit=angestellt", {
        frage: "erwerbstaetigkeit",
      })
    ).text();

    expect(html).toMatch(/value="angestellt"[^>]*checked/);
  });

  it("answers unknown questions with 404", async () => {
    const response = await render(FragePage, "/konfigurator/gibtsnicht", { frage: "gibtsnicht" });

    expect(response.status).toBe(404);
  });
});

describe("Konfigurator result page", () => {
  it("shows the given answers and the dummy checklist as KERN task list", async () => {
    const html = await (
      await render(ErgebnisPage, "/konfigurator/ergebnis?erwerbstaetigkeit=selbststaendig&familienstand=getrennt")
    ).text();

    expect(html).toContain("Wenn Sie Eltern werden");
    expect(html).toContain("Selbstständig");
    expect(html).toContain("Getrennt");
    expect(html).toContain("16 Schritte");
    expect(html).toContain('<h2 class="kern-heading">Vor der Geburt</h2>');
    expect(html).toContain('class="kern-task-list__item"');
    expect(html).toContain("Erledigt");
  });

  it("works without answers (skipped)", async () => {
    const html = await (await render(ErgebnisPage, "/konfigurator/ergebnis")).text();

    expect(html).toContain("Ihre Angaben:");
    expect(html).toContain("keine");
  });
});
