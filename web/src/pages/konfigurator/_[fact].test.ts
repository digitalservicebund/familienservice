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
  it("renders a single choice question as KERN radio group with progress", async () => {
    const html = await (await render("/konfigurator/familie", { fact: "familie" })).text();

    expect(html).toContain('<progress id="kern-progress" max="10" value="3">');
    expect(html).toContain("Frage 3 von 10");
    expect(html).toMatch(
      /<h1 class="kern-heading-large"[^>]*>Wie ist Ihre Familiensituation\?<\/h1>/,
    );
    expect(html).toMatch(
      /<form action="\/konfigurator\/e1_erwerb" data-konfigurator-fact="familie" hidden>/,
    );
    expect(html.match(/class="kern-form-check__radio"/g)).toHaveLength(6);
    expect(html).toContain('href="/konfigurator/bezugsdatum"');
  });

  it("renders a multiple choice question as KERN checkboxes", async () => {
    const html = await (await render("/konfigurator/e1_erwerb", { fact: "e1_erwerb" })).text();

    expect(html.match(/class="kern-form-check__checkbox"/g)).toHaveLength(9);
    expect(html).toContain("Mehrere Antworten möglich");
  });

  it("renders the date question as KERN date input: day, month and year", async () => {
    const html = await (await render("/konfigurator/bezugsdatum", { fact: "bezugsdatum" })).text();

    expect(html).toMatch(
      /<h1 class="kern-heading-large"[^>]*>Geburtsdatum bzw\. errechneter Entbindungstermin<\/h1>/,
    );
    expect(html).toContain("kern-fieldset__body--horizontal");
    expect(html.match(/inputmode="numeric"/g)).toHaveLength(3);
    expect(html).toMatch(
      /class="kern-form-input__input kern-form-input__input--width-4"[^>]*id="bezugsdatum-jahr"/,
    );
    for (const label of ["Tag", "Monat", "Jahr"]) expect(html).toContain(`>${label}</label>`);
    expect(html).toContain("Zum Beispiel: 12 3 2027");
  });

  it("starts at the intro and sends the last question to the result page", async () => {
    const first = await (
      await render("/konfigurator/kind_geboren", { fact: "kind_geboren" })
    ).text();
    const last = await (
      await render("/konfigurator/besonderheiten", { fact: "besonderheiten" })
    ).text();

    expect(first).toContain('href="/konfigurator"');
    expect(last).toMatch(/<form action="\/konfigurator\/ergebnis"/);
    expect(last).toContain('href="/konfigurator/buergergeld"');
  });

  it("ignores answers in the URL: the server never sees nor renders them", async () => {
    const html = await (
      await render("/konfigurator/familie?familie=paar", { fact: "familie" })
    ).text();

    expect(html).not.toMatch(/checked/);
    expect(html).not.toContain('type="hidden"');
  });

  it("answers unknown questions with 404", async () => {
    const response = await render("/konfigurator/gibtsnicht", { fact: "gibtsnicht" });

    expect(response.status).toBe(404);
  });
});
