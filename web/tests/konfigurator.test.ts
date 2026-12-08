import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import FactPage from "../src/pages/konfigurator/[fact].astro";
import ResultPage from "../src/pages/konfigurator/ergebnis.astro";
import StartPage from "../src/pages/konfigurator/index.astro";

async function render(
  page: Parameters<AstroContainer["renderToResponse"]>[0],
  path: string,
  params = {},
) {
  const container = await AstroContainer.create();
  return container.renderToResponse(page, {
    params,
    request: new Request(`http://localhost${path}`),
  });
}

describe("Konfigurator start page", () => {
  it("leads to the first question or skips to the result", async () => {
    const html = await (await render(StartPage, "/konfigurator")).text();

    expect(html).toContain("Eltern werden");
    expect(html).toContain('href="/konfigurator/rolle"');
    expect(html).toContain('href="/konfigurator/ergebnis"');
    expect(html).toContain("Das ist ein Prototyp.");
  });
});

describe("Konfigurator question page", () => {
  it("renders the question as KERN radio group with progress, sending to the next question", async () => {
    const html = await (await render(FactPage, "/konfigurator/rolle", { fact: "rolle" })).text();

    expect(html).toContain('<progress id="kern-progress" max="7" value="1">');
    expect(html).toContain("Frage 1 von 7");
    expect(html).toMatch(/<h1 class="kern-heading-large"[^>]*>Wer sind Sie für das Kind\?<\/h1>/);
    expect(html).toMatch(/<form method="get" action="\/konfigurator\/erwerbsart">/);
    expect(html.match(/class="kern-form-check__radio"/g)).toHaveLength(2);
    expect(html).toContain('href="/konfigurator"');
  });

  it("keeps earlier answers and sends the last question to the result page", async () => {
    const response = await render(FactPage, "/konfigurator/einkommen?arbeitszeit=gar-nicht", {
      fact: "einkommen",
    });
    const html = await response.text();

    expect(html).toMatch(/<form method="get" action="\/konfigurator\/ergebnis">/);
    expect(html).toMatch(/<input type="hidden" name="arbeitszeit" value="gar-nicht"/);
    expect(html).toContain('href="/konfigurator/arbeitszeit?arbeitszeit=gar-nicht"');
  });

  it("preselects the given answer when going back", async () => {
    const html = await (
      await render(FactPage, "/konfigurator/rolle?rolle=anderer-elternteil", { fact: "rolle" })
    ).text();

    expect(html).toMatch(/value="anderer-elternteil"[^>]*checked/);
  });

  it("answers unknown questions with 404", async () => {
    const response = await render(FactPage, "/konfigurator/gibtsnicht", { fact: "gibtsnicht" });

    expect(response.status).toBe(404);
  });
});

describe("Konfigurator result page", () => {
  it("shows the given answers, the Familienleistungen and the relevant tasks", async () => {
    const fatherFullTime = new URLSearchParams({
      rolle: "anderer-elternteil",
      erwerbsart: "angestellt",
      wohnsitz_de: "ja",
      kind_im_haushalt: "ja",
      arbeitszeit: "mehr-als-32-stunden",
    });
    const html = await (
      await render(ResultPage, `/konfigurator/ergebnis?${fatherFullTime}`)
    ).text();

    expect(html).toContain("Wenn Sie Eltern werden");
    expect(html).toContain("Anderer Elternteil");
    expect(html).toContain("Voraussetzungen nicht erfüllt");
    expect(html).toContain("(§ 1 Abs. 1 Nr. 4, Abs. 6 BEEG)");
    expect(html).toContain("12 Schritte");
    expect(html).toContain('<h2 class="kern-heading">Vor der Geburt</h2>');
    expect(html).toContain('class="kern-task-list__item"');
    expect(html).not.toContain("Elterngeld beantragen");
  });

  it("works without answers (skipped)", async () => {
    const html = await (await render(ResultPage, "/konfigurator/ergebnis")).text();

    expect(html).toContain("Ihre Angaben:");
    expect(html).toContain("keine");
    expect(html).toContain("Noch offen");
    expect(html).toContain("16 Schritte");
  });
});
