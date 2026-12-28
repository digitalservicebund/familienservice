import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import TaskPage from "./[id].astro";

async function render(id: string) {
  const container = await AstroContainer.create();
  return container.renderToResponse(TaskPage, {
    params: { id },
    request: new Request(`http://localhost/konfigurator/schritt/${id}`),
  });
}

describe("Konfigurator detail page of a step", () => {
  it("shows when, where and the detail information", async () => {
    const response = await render("4");
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toMatch(
      /<h1[^>]*>Bei Beschäftigungsverbot: Attest beim Arbeitgeber vorlegen<\/h1>/,
    );
    expect(html).toContain("Empfehlung: so schnell wie möglich");
    expect(html).toContain('<h2 class="kern-heading-medium">Unterlagen</h2>');
    expect(html).toContain("Mutterschutzlohn</a");
  });

  it("leads back to the checklist with a breadcrumb instead of the back link", async () => {
    const html = await (await render("4")).text();

    expect(html).toMatch(/href="\/"[^>]*>\s*Startseite/);
    expect(html).toMatch(/href="\/konfigurator\/ergebnis"[^>]*>\s*Eltern werden/);
    expect(html).not.toContain("data-konfigurator-back");
  });

  it.each(["8", "21", "gibtsnicht"])("answers %s, without content, with 404", async (id) => {
    expect((await render(id)).status).toBe(404);
  });
});
