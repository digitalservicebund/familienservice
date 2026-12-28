/**
 * The detail information of the checklist steps: HTML with KERN classes from the design prototype,
 * one file per topic in ./content. Only for the server: the browser doesn't need the texts, so this
 * is not part of ./data.ts.
 */
import type { Task } from "./types";

const files = import.meta.glob<string>("./content/*.html", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** A paragraph "Tipp: …", most of them in a blockquote */
const TIP =
  /<blockquote>\s*<p class="kern-body">\s*Tipp:\s*([\s\S]*?)<\/p>\s*<\/blockquote>|<p class="kern-body">\s*Tipp:\s*([\s\S]*?)<\/p>/g;

/** The tips as boxes with the title "Tipp", styled on the detail page */
function withTipBoxes(html: string): string {
  return html.replace(
    TIP,
    (_match, quoted?: string, plain?: string) =>
      `<div class="tip"><p class="kern-body kern-body--bold tip__title">Tipp</p>` +
      `<p class="kern-body">${quoted ?? plain}</p></div>`,
  );
}

/** The HTML of the step's detail page, if it has one */
export function taskContent(task: Task): string | undefined {
  const html = task.content && files[`./content/${task.content}.html`];
  return html ? withTipBoxes(html) : undefined;
}
