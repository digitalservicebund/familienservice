import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import BodyText from "../src/components/kern/BodyText.astro";
import Link from "../src/components/kern/Link.astro";

async function render(component: typeof BodyText | typeof Link, props: Record<string, unknown>) {
  const container = await AstroContainer.create();
  return container.renderToString(component, { props, slots: { default: "Text" } });
}

describe("BodyText", () => {
  it.each([
    [{}, '<p class="kern-body">Text</p>'],
    [{ size: "large" }, '<p class="kern-body kern-body--large">Text</p>'],
    [{ size: "small" }, '<p class="kern-body kern-body--small">Text</p>'],
  ])("renders %o as KERN body text", async (props, expected) => {
    expect(await render(BodyText, props)).toContain(expected);
  });
});

describe("Link", () => {
  it.each([
    [{ href: "/elterngeld" }, '<a class="kern-link" href="/elterngeld">Text</a>'],
    [
      { href: "/elterngeld", size: "small" },
      '<a class="kern-link kern-link--small" href="/elterngeld">Text</a>',
    ],
    [
      { href: "/", icon: "arrow-back" },
      '<a class="kern-link" href="/"><span class="kern-icon kern-icon--arrow-back" aria-hidden="true"></span>Text</a>',
    ],
  ])("renders %o as KERN link", async (props, expected) => {
    expect(await render(Link, props)).toContain(expected);
  });
});
