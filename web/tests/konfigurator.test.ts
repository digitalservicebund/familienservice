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

  it("asks to turn on JavaScript, as the answers are only processed in the browser", async () => {
    const html = await (await render(StartPage, "/konfigurator")).text();

    expect(html).toMatch(/<noscript>[\s\S]*Bitte aktivieren Sie JavaScript/);
  });
});

describe("Konfigurator question page", () => {
  it("renders the question as KERN radio group with progress, leading to the next question", async () => {
    const html = await (await render(FactPage, "/konfigurator/rolle", { fact: "rolle" })).text();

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
    const html = await (
      await render(FactPage, "/konfigurator/einkommen", { fact: "einkommen" })
    ).text();

    expect(html).toMatch(/<form action="\/konfigurator\/ergebnis"/);
    expect(html).toContain('href="/konfigurator/arbeitszeit"');
  });

  it("ignores answers in the URL: the server never sees nor renders them", async () => {
    const html = await (
      await render(FactPage, "/konfigurator/rolle?rolle=anderer-elternteil", { fact: "rolle" })
    ).text();

    expect(html).not.toMatch(/checked/);
    expect(html).not.toContain('type="hidden"');
  });

  it("answers unknown questions with 404", async () => {
    const response = await render(FactPage, "/konfigurator/gibtsnicht", { fact: "gibtsnicht" });

    expect(response.status).toBe(404);
  });
});

describe("Konfigurator result page", () => {
  it("renders every answer, status and task for the browser to choose from", async () => {
    const html = await (await render(ResultPage, "/konfigurator/ergebnis")).text();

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
    const html = await (await render(ResultPage, "/konfigurator/ergebnis")).text();

    expect(html).toMatch(/<dialog class="kern-dialog"[^>]*data-share-dialog/);
    expect(html).toContain("Checkliste teilen");
    expect(html).toMatch(/<input[^>]*id="share-link"[^>]*>/);
    expect(html).not.toMatch(/<input[^>]*value=/);
  });
});
