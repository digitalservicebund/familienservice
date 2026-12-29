import { describe, expect, it } from "vitest";

import { renderMarkdown } from "./markdown";

describe("renderMarkdown", () => {
  it("renders Markdown and escapes raw HTML from the CMS", () => {
    expect(renderMarkdown("**fett** <script>alert(1)</script>")).toBe(
      '<p class="kern-body"><strong>fett</strong> &lt;script&gt;alert(1)&lt;/script&gt;</p>\n',
    );
  });

  it("adds the KERN classes to lists, links and tables", () => {
    const html = renderMarkdown(
      "- [Antrag](https://example.org)\n\n1. eins\n\n| Monat | Betrag |\n| --- | --- |\n| 1 | 300 Euro |",
    );

    expect(html).toContain('<ul class="kern-list kern-list--bullet">');
    expect(html).toContain('<a href="https://example.org" class="kern-link">Antrag</a>');
    expect(html).toContain('<ol class="kern-list kern-list--number">');
    expect(html).toContain(
      '<div class="kern-table-responsive" tabindex="0">\n<table class="kern-table">',
    );
    expect(html).toContain('<thead class="kern-table__head">');
    expect(html).toContain('<tr class="kern-table__row">');
    expect(html).toContain('<th scope="col" class="kern-table__header">Monat</th>');
    expect(html).toContain('<tbody class="kern-table__body">');
    expect(html).toContain('<td class="kern-table__cell">300 Euro</td>');
  });

  it("puts headings below the page heading, with KERN sizes up to <h4>", () => {
    expect(renderMarkdown("# Eins\n\n## Zwei\n\n### Drei\n\n#### Vier")).toBe(
      '<h2 class="kern-heading-large">Eins</h2>\n' +
        '<h3 class="kern-heading-medium">Zwei</h3>\n' +
        '<h4 class="kern-heading-small">Drei</h4>\n' +
        '<h4 class="kern-heading-small">Vier</h4>\n',
    );
    expect(renderMarkdown("# Eins", 3)).toBe('<h3 class="kern-heading-medium">Eins</h3>\n');
    // The page has its own <h1>
    expect(renderMarkdown("# Eins", 1)).toBe('<h2 class="kern-heading-large">Eins</h2>\n');
    expect(renderMarkdown("## Zwei", 1)).toBe('<h2 class="kern-heading-large">Zwei</h2>\n');
  });

  it("renders quotes as tip boxes, if asked for", () => {
    expect(renderMarkdown("> Ein *guter* Tipp", 2, { tips: true })).toBe(
      '<div class="tip">\n<p class="kern-body kern-body--bold tip__title">Tipp</p>\n' +
        '<p class="kern-body">Ein <em>guter</em> Tipp</p>\n</div>\n',
    );
    expect(renderMarkdown("> Zitat")).toBe(
      '<blockquote>\n<p class="kern-body">Zitat</p>\n</blockquote>\n',
    );
  });

  it("returns an empty string for empty fields", () => {
    expect(renderMarkdown(null)).toBe("");
    expect(renderMarkdown("")).toBe("");
  });
});
