import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";

import BodyText from "./BodyText.astro";

async function render(props: Record<string, unknown>) {
  const container = await AstroContainer.create();
  return container.renderToString(BodyText, { props, slots: { default: "Text" } });
}

describe("BodyText", () => {
  it.each([
    [{}, '<p class="kern-body">Text</p>'],
    [{ size: "large" }, '<p class="kern-body kern-body--large">Text</p>'],
    [{ size: "small" }, '<p class="kern-body kern-body--small">Text</p>'],
  ])("renders %o as KERN body text", async (props, expected) => {
    expect(await render(props)).toContain(expected);
  });
});
