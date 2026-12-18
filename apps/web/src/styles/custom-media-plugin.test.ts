import postcss from "postcss";
import postcssCustomMedia from "postcss-custom-media";
import { describe, expect, it } from "vitest";

import { CUSTOM_MEDIA, injectCustomMedia } from "./custom-media-plugin.js";
import tokensCss from "./tokens.css?raw";

describe("custom media plugin", () => {
  it("copies the custom media of tokens.css", () => {
    const tokens = tokensCss;
    for (const line of CUSTOM_MEDIA.split("\n")) {
      if (line.trim().length > 0) {
        expect(tokens).toContain(line.trim());
      }
    }
  });

  it("expands a custom media query in a component module", async () => {
    const source = "@media (--split) { .pane { display: flex; } }\n";
    const result = await postcss([
      injectCustomMedia,
      postcssCustomMedia({ preserve: false }),
    ]).process(source, { from: "Button.module.css" });
    expect(result.css).toContain("@media (min-width: 1100px)");
    expect(result.css).not.toContain("@custom-media");
  });

  it("leaves tokens.css to define the queries itself", async () => {
    const source =
      "@custom-media --split (min-width: 1100px);\n@media (--split) { .a { color: red; } }\n";
    const result = await postcss([
      injectCustomMedia,
      postcssCustomMedia({ preserve: false }),
    ]).process(source, { from: "tokens.css" });
    expect(result.css.match(/min-width: 1100px/g)?.length).toBe(1);
  });
});
