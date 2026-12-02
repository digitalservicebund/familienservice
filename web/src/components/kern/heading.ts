/**
 * KERN heading class per semantic level (https://www.kern-ux.de/komponenten/text/heading),
 * following KERN's hierarchy for pages with four and more levels. Used by Heading.astro and for
 * headings in Markdown from the CMS.
 */
export const headingClasses = {
  1: "kern-heading-x-large",
  2: "kern-heading-large",
  3: "kern-heading-medium",
  4: "kern-heading-small",
} as const;

export type HeadingLevel = keyof typeof headingClasses;
