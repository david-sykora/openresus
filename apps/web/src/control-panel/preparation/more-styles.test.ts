import { describe, expect, it } from "vitest";

import { parseRules } from "../../styles/css-rules.test-support.js";
import BUTTON from "../../ui/Button.module.css?raw";
import CONTROL_LINK from "./control-link-section.module.css?raw";
import COPY_BUTTON from "./copy-link-button.module.css?raw";
import END_ACTIONS from "./end-actions.module.css?raw";
import LINK_ROW from "./link-row.module.css?raw";
import MORE_SECTION from "./more-section.module.css?raw";
import MORE_VIEW from "./more-view.module.css?raw";
import PROFILE_CHOICES from "./profile-choices.module.css?raw";

/** The declarations of every rule with this selector, in file order: the base rule first, then the `--split` one. */
function rulesOf(css: string, selector: string): readonly ReadonlyMap<string, string>[] {
  return parseRules(css)
    .filter((rule) => rule.selector === selector)
    .map((rule) => rule.declarations);
}

/** A value in rem as pixels at the 16 px root of the tokens. */
function pixels(rem: string | undefined): number {
  return Number.parseFloat(rem ?? "") * 16;
}

describe("SX-76 the look of the sections of More", () => {
  it("SX-76 gives a section 20 px above and 24 px below on a phone, 24 px both ways from --split, with a 1 px hairline under it", () => {
    const [phone, split] = rulesOf(MORE_SECTION, ".section");
    expect(phone?.get("padding-block")).toBe("1.25rem var(--app-space-5)");
    expect(split?.get("padding-block-start")).toBe("var(--app-space-5)");
    expect(phone?.get("border-block-end")).toBe("var(--border-width) solid var(--color-hairline)");
    expect(phone?.get("gap")).toBe("var(--app-space-3)");
  });

  it("SX-76 sets the h2 at 17 px, bold, and at 18 px from --split", () => {
    const [phone, split] = rulesOf(MORE_SECTION, ".title");
    expect(pixels(phone?.get("font-size"))).toBe(17);
    expect(phone?.get("font-weight")).toBe("700");
    expect(split?.get("font-size")).toBe("var(--font-size-heading)");
  });

  it("SX-76 SX-79 gives the section of the toggle 8 px above, phone and desktop", () => {
    const [phone, split] = rulesOf(MORE_SECTION, ".toggle");
    expect(phone?.get("padding-block-start")).toBe("var(--app-space-2)");
    expect(split?.get("padding-block-start")).toBe("var(--app-space-2)");
  });

  it("SX-76 puts 24 px under the end block and 20 px above it", () => {
    expect(rulesOf(MORE_VIEW, ".end")[0]?.get("padding-block")).toBe("1.25rem var(--app-space-5)");
  });
});

describe("SX-77 the look of the control link", () => {
  it("SX-77 stands the QR code centred over its caption, the link row and the note in one column on a phone", () => {
    expect(rulesOf(CONTROL_LINK, ".layout")[0]?.get("flex-direction")).toBe("column");
    expect(rulesOf(CONTROL_LINK, ".figure")[0]?.get("align-items")).toBe("center");
    expect(rulesOf(CONTROL_LINK, ".caption")[0]?.get("text-align")).toBe("center");
    expect(rulesOf(CONTROL_LINK, ".caption")[0]?.get("font-weight")).toBe("600");
    expect(rulesOf(CONTROL_LINK, ".caption")[0]?.get("font-size")).toBe("var(--font-size-label)");
  });

  it("SX-77 puts the QR code on the left from --split, 160 px wide with a gap of 32 px, over the three rows of the right column 12 px apart", () => {
    const [layout] = rulesOf(CONTROL_LINK, ".layout").slice(1);
    expect(pixels(layout?.get("grid-template-columns")?.split(" ")[0])).toBe(160);
    expect(layout?.get("gap")).toBe("var(--app-space-3) 2rem");
    expect(rulesOf(CONTROL_LINK, ".qr")[1]?.get("grid-row")).toBe("1 / -1");
    expect(rulesOf(CONTROL_LINK, ".caption")[1]?.get("grid-column")).toBe("2");
    expect(rulesOf(CONTROL_LINK, ".link")[1]?.get("grid-row")).toBe("2");
    expect(rulesOf(CONTROL_LINK, ".note")[1]?.get("grid-row")).toBe("3");
  });

  it("SX-77 draws the link in the mono font at 13 px, muted, cut with an ellipsis, inside a frame with 4 px 4 px 4 px 12 px padding and 8 px corners", () => {
    const field = rulesOf(LINK_ROW, ".field")[0];
    expect(field?.get("font-family")).toBe("var(--font-mono)");
    expect(pixels(field?.get("font-size"))).toBe(13);
    expect(field?.get("color")).toBe("var(--color-ink-muted)");
    expect(field?.get("text-overflow")).toBe("ellipsis");
    expect(field?.get("border")).toBe("none");
    const row = rulesOf(LINK_ROW, ".row")[0];
    expect(row?.get("padding")).toBe(
      "var(--app-space-1) var(--app-space-1) var(--app-space-1) var(--app-space-3)",
    );
    expect(row?.get("border")).toBe("var(--border-width) solid var(--color-hairline)");
    expect(row?.get("border-radius")).toBe("var(--radius-sm)");
  });

  it("SX-77 sizes the note at 14 px, muted", () => {
    const note = rulesOf(CONTROL_LINK, ".note")[0];
    expect(note?.get("font-size")).toBe("var(--font-size-small)");
    expect(note?.get("color")).toBe("var(--color-ink-muted)");
  });

  it("SX-77 gives the copy button the width of the longer of its two labels instead of a fixed width", () => {
    expect(rulesOf(COPY_BUTTON, ".sized")[0]?.get("display")).toBe("grid");
    expect(rulesOf(COPY_BUTTON, ".sized")[0]?.get("width")).toBe("auto");
    expect(rulesOf(COPY_BUTTON, ".sizer")[0]?.get("visibility")).toBe("hidden");
    expect(rulesOf(COPY_BUTTON, ".sizer")[0]?.get("height")).toBe("0");
    expect(rulesOf(COPY_BUTTON, ".sized > *")[0]?.get("grid-area")).toBe("1 / 1");
  });
});

describe("SX-77 the sizer of the copy button mirrors the outline button", () => {
  it("SX-77 takes border, padding, font size and weight and the gap of the icon from the outline button of ui/Button", () => {
    const outline = rulesOf(BUTTON, ".outline")[0];
    const sizer = rulesOf(COPY_BUTTON, ".sizer")[0];
    expect(outline?.get("border")).toBe("0.125rem solid var(--color-ink)");
    expect(outline?.get("padding")).toBe("0 var(--app-space-3)");
    // 2 px border + 12 px padding = 14 px on each side.
    expect(pixels(sizer?.get("padding-inline"))).toBe(2 + 12);
    expect(outline?.get("font-size")).toBe(sizer?.get("font-size"));
    expect(outline?.get("font-weight")).toBe(sizer?.get("font-weight"));
    // 14 px, the 18 px icon and the gap of the button before the label.
    expect(pixels(outline?.get("gap"))).toBe(6);
    expect(rulesOf(COPY_BUTTON, ".withIcon .sizer")[0]?.get("padding-inline-start")).toBe(
      "calc(0.875rem + 1.125rem + 0.375rem)",
    );
  });
});

describe("SX-79 the look of the profile choices", () => {
  it("SX-79 keeps a choice the width of its column on a phone and 400 px wide from --split", () => {
    const [phone, split] = rulesOf(PROFILE_CHOICES, ".choice");
    expect(phone?.get("max-width")).toBeUndefined();
    expect(pixels(split?.get("max-width"))).toBe(400);
  });

  it("SX-79 stands the parts of the open section 8 px apart and 4 px under the toggle, the help line 4 px lower", () => {
    const choices = rulesOf(PROFILE_CHOICES, ".choices")[0];
    expect(choices?.get("gap")).toBe("var(--app-space-2)");
    expect(choices?.get("padding-block-start")).toBe("var(--app-space-1)");
    expect(rulesOf(PROFILE_CHOICES, ".help")[0]?.get("margin-block-start")).toBe(
      "var(--app-space-1)",
    );
    expect(rulesOf(PROFILE_CHOICES, ".line")[0]?.get("font-size")).toBe("var(--font-size-small)");
    expect(rulesOf(PROFILE_CHOICES, ".line")[0]?.get("color")).toBe("var(--color-ink-muted)");
  });
});

describe("SX-79 the groups of the connected models", () => {
  it("SX-79 sets a model's group in the look of the shared choice, 8 px off the line above it", () => {
    const group = rulesOf(PROFILE_CHOICES, ".modelGroup")[0];
    expect(group?.get("gap")).toBe("var(--app-space-2)");
    expect(group?.get("margin-block-start")).toBe("var(--app-space-2)");
  });
});

describe("SX-80 the look of the end block", () => {
  it("SX-80 fills the column with the end buttons on a phone and gives them their own width from --split", () => {
    const [phone, split] = rulesOf(END_ACTIONS, ".ending");
    expect(phone?.get("align-items")).toBe("stretch");
    expect(split?.get("align-items")).toBe("flex-start");
  });

  it("SX-80 puts the underlined About link under the end buttons with 8 px between them", () => {
    expect(rulesOf(MORE_VIEW, ".end")[0]?.get("gap")).toBe("var(--app-space-2)");
    expect(rulesOf(MORE_VIEW, ".end")[0]?.get("flex-direction")).toBe("column");
  });
});
