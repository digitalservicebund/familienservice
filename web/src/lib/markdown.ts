import MarkdownIt, { type Token } from "markdown-it";

import { type HeadingLevel, headingClasses } from "../components/kern/heading";

/**
 * Renders Markdown from the CMS as HTML with KERN classes (body text, lists, tables, links,
 * headings), so it needs no styled wrapper. Raw HTML in the Markdown is escaped.
 */

const kernClasses: Record<string, string> = {
  paragraph_open: "kern-body",
  bullet_list_open: "kern-list kern-list--bullet",
  ordered_list_open: "kern-list kern-list--number",
  table_open: "kern-table",
  thead_open: "kern-table__head",
  tbody_open: "kern-table__body",
  tr_open: "kern-table__row",
  th_open: "kern-table__header",
  td_open: "kern-table__cell",
  link_open: "kern-link",
};

function addKernClasses(tokens: Token[], topHeadingLevel: HeadingLevel) {
  for (const [index, token] of tokens.entries()) {
    if (token.type === "heading_open") {
      // Below the page heading: "#" becomes topHeadingLevel; KERN has sizes up to <h4>
      // and the page has its own <h1>
      const shifted = Number(token.tag.slice(1)) + topHeadingLevel - 1;
      const level = Math.max(2, Math.min(shifted, 4)) as HeadingLevel;
      token.tag = tokens[index + 2].tag = `h${level}`; // heading_open, inline, heading_close
      token.attrJoin("class", headingClasses[level]);
    } else if (token.type in kernClasses) {
      // Markdown tables only have <th> in the header row
      if (token.type === "th_open") token.attrSet("scope", "col");
      token.attrJoin("class", kernClasses[token.type]);
    }
    if (token.children) addKernClasses(token.children, topHeadingLevel);
  }
}

const markdownIt = new MarkdownIt({ html: false });
markdownIt.core.ruler.push("kern", (state) =>
  // Set by renderMarkdown
  addKernClasses(state.tokens, state.env.topHeadingLevel as HeadingLevel),
);

// KERN responsive table: scrolls horizontally on small screens, also with the keyboard
markdownIt.renderer.rules.table_open = (tokens, index, options, _env, renderer) =>
  `<div class="kern-table-responsive" tabindex="0">\n${renderer.renderToken(tokens, index, options)}`;
markdownIt.renderer.rules.table_close = (tokens, index, options, _env, renderer) =>
  `${renderer.renderToken(tokens, index, options)}</div>\n`;

// Quotes as boxes with the title "Tipp", if asked for (see renderMarkdown)
markdownIt.renderer.rules.blockquote_open = (_tokens, _index, _options, env) =>
  env?.tips
    ? '<div class="tip">\n<p class="kern-body kern-body--bold tip__title">Tipp</p>\n'
    : "<blockquote>\n";
markdownIt.renderer.rules.blockquote_close = (_tokens, _index, _options, env) =>
  env?.tips ? "</div>\n" : "</blockquote>\n";

/**
 * @param topHeadingLevel level of a Markdown "#" heading, i.e. the first level below the
 *   surrounding page heading (default <h2>, below the <h1> of the page). With 1, the text keeps its levels: "##" is an <h2>, and so is "#"
 * @param options.tips renders quotes ("> …") as tip boxes; the page has to style .tip
 */
export function renderMarkdown(
  markdown: string | null | undefined,
  topHeadingLevel: HeadingLevel = 2,
  { tips = false } = {},
): string {
  return markdown ? markdownIt.render(markdown, { topHeadingLevel, tips }) : "";
}
