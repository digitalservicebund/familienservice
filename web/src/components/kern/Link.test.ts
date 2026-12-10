import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import Link from "./Link.astro";

async function render(props: Record<string, unknown>) {
  const container = await AstroContainer.create();
  return container.renderToString(Link, { props, slots: { default: "Text" } });
}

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
    expect(await render(props)).toContain(expected);
  });
});
