import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mockStrapi } from "../../lib/strapi-mock";
import ResultPage from "./ergebnis.astro";

beforeEach(() => {
  mockStrapi([{ schluessel: "kindergeld-beantragen" }]);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function render(path: string) {
  const container = await AstroContainer.create();
  return container.renderToResponse(ResultPage, {
    request: new Request(`http://localhost${path}`),
  });
}

describe("Konfigurator result page", () => {
  it("renders every step as KERN card for the browser to choose from", async () => {
    const html = await (await render("/konfigurator/ergebnis")).text();

    expect(html).toContain("Wenn Sie Eltern werden");
    expect(html).toMatch(/<div[^>]* data-konfigurator-result hidden[\s>]/);
    expect(html).toContain("Nächste Schritte");
    expect(html).toMatch(/class="kern-grid kern-grid-cols-1 kern-grid-cols-2-lg kern-gap-lg"/);
    // Every step among the next steps, those only relevant before the birth also among the past ones,
    // and every step among the done and the not needed ones
    expect(html.match(/<article class="kern-card[^"]*"[^>]*data-task-id="\d+"/g)).toHaveLength(
      3 * 47 + 12,
    );
    expect(html).toMatch(/<div class="past[^"]*" data-past-tasks hidden[\s>]/);
    expect(html).toContain("Vergangene Schritte");
  });

  it("renders a card with the deadline as written, the place and hidden deadline badges", async () => {
    const html = await (await render("/konfigurator/ergebnis")).text();

    expect(html).toContain("Kindergeld beantragen");
    expect(html).toContain("bis 6 Monate nach der Geburt");
    expect(html).toContain("Familienkasse");
    expect(html).toContain('class="kern-icon kern-icon--calendar-today"');
    expect(html.match(/data-status="expired" hidden/g)).toHaveLength(3 * 47 + 12);
    expect(html).toContain("Frist läuft bald ab");
  });

  it("has small buttons on the cards, so both fit side by side", async () => {
    const html = await (await render("/konfigurator/ergebnis")).text();

    expect(html).toMatch(/class="task-mark task-mark--card"/);
    expect(html).toMatch(/class="kern-btn kern-btn--primary kern-btn--small"[^>]*data-mark="done"/);
  });

  it("links the steps with a published detail page, the others not", async () => {
    const html = await (await render("/konfigurator/ergebnis")).text();

    expect(html).toMatch(/href="\/konfigurator\/schritt\/27"[^>]*>\s*Kindergeld beantragen/);
    expect(html).not.toContain('href="/konfigurator/schritt/8"');
  });

  it("stays usable without links when the CMS is not reachable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockStrapi([], 500);
    const response = await render("/konfigurator/ergebnis");
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain("Kindergeld beantragen");
    expect(html).not.toContain('href="/konfigurator/schritt/');
  });

  it("leads to the questions and offers sharing, the link only once the browser has answers", async () => {
    const html = await (await render("/konfigurator/ergebnis")).text();

    expect(html).toMatch(/href="\/konfigurator\/kind_geboren"[^>]*>[\s\S]*?Angaben ändern/);
    expect(html).not.toContain('href="/konfigurator/bezugsdatum"');
    expect(html).toContain("Teilen und Exportieren");
    expect(html).toMatch(/<li data-share hidden[\s>]/);
    expect(html).toContain("PDF herunterladen");
  });
});
