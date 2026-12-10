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
  it("shows the given answers, the Familienleistungen and the relevant tasks", async () => {
    const fatherFullTime = new URLSearchParams({
      rolle: "anderer-elternteil",
      erwerbsart: "angestellt",
      wohnsitz_de: "ja",
      kind_im_haushalt: "ja",
      arbeitszeit: "mehr-als-32-stunden",
    });
    const html = await (await render(`/konfigurator/ergebnis?${fatherFullTime}`)).text();

    expect(html).toContain("Wenn Sie Eltern werden");
    expect(html).toContain("Anderer Elternteil");
    expect(html).toContain("Voraussetzungen nicht erfüllt");
    expect(html).toContain("12 Schritte");
    expect(html).toContain('<h2 class="kern-heading-large">Vor der Geburt</h2>');
    expect(html).toContain('class="kern-task-list__item"');
    expect(html).not.toContain("Elterngeld beantragen");
  });

  it("works without answers (skipped)", async () => {
    const html = await (await render("/konfigurator/ergebnis")).text();

    expect(html).toContain("Ihre Angaben:");
    expect(html).toContain("keine");
    expect(html).toContain("Noch offen");
    expect(html).toContain("16 Schritte");
  });
});
