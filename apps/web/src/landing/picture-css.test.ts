import { describe, expect, it } from "vitest";

import { parseRules } from "../styles/css-rules.test-support.js";
import DEVICE from "./DevicePicture.module.css?raw";
import ENLARGE from "./EnlargeablePicture.module.css?raw";
import FRAME from "./FramedPicture.module.css?raw";
import LAZY from "./LazyPicture.module.css?raw";
import DIALOG from "./PictureDialog.module.css?raw";

/** The longest the picture takes to fade in, in milliseconds (LN-23). */
const MAX_FADE_MS = 200;

function rulesOf(css: string, selector: string): readonly ReadonlyMap<string, string>[] {
  return parseRules(css)
    .filter((rule) => rule.selector === selector)
    .map((rule) => rule.declarations);
}

describe("the CSS of the landing pictures", () => {
  it("LN-23 the box is the soft surface while the picture loads", () => {
    expect(rulesOf(LAZY, ".box")[0]?.get("background-color")).toBe("var(--color-soft)");
  });

  it("LN-23 the picture is transparent until it has loaded and fades in over at most 200 ms", () => {
    const image = rulesOf(LAZY, ".image")[0];
    expect(image?.get("opacity")).toBe("0");
    const transition = image?.get("transition") ?? "";
    const milliseconds = Number(/(\d+)ms/u.exec(transition)?.[1] ?? Number.NaN);
    expect(transition).toMatch(/^opacity \d+ms/u);
    expect(milliseconds).toBeGreaterThan(0);
    expect(milliseconds).toBeLessThanOrEqual(MAX_FADE_MS);
    expect(rulesOf(LAZY, ".imageLoaded")[0]?.get("opacity")).toBe("1");
  });

  it("LN-23 with prefers-reduced-motion the picture does not fade", () => {
    expect(LAZY).toMatch(/@media \(prefers-reduced-motion: reduce\)/u);
    expect(rulesOf(LAZY, ".image").some((rule) => rule.get("transition") === "none")).toBe(true);
  });

  it("LL-24 LL-33 the frame is the plain paper frame: the 16:10 ratio, a 1 px hairline, 8 px corners and the soft surface, all from tokens", () => {
    const frame = rulesOf(FRAME, ".frame")[0];
    expect(frame?.get("aspect-ratio")).toBe("16 / 10");
    expect(frame?.get("background-color")).toBe("var(--color-soft)");
    expect(frame?.get("border")).toBe("var(--border-width) solid var(--color-hairline)");
    expect(frame?.get("border-radius")).toBe("var(--radius-sm)");
    expect(frame?.get("overflow")).toBe("hidden");
    expect(FRAME).not.toMatch(/checker|--frame-|shadow/u);
  });

  it("LL-24 the frame has no window bar and no lamps", () => {
    expect(FRAME).not.toMatch(/\.bar|\.lamp|electrode/u);
    expect(rulesOf(FRAME, ".bar")).toHaveLength(0);
    expect(rulesOf(FRAME, ".lamp")).toHaveLength(0);
  });

  it("LL-24 the magnifier badge is 44 px, round, on the paper surface with a field-border edge, in the lower right corner", () => {
    const badge = rulesOf(ENLARGE, ".badge")[0];
    expect(badge?.get("width")).toBe("2.75rem");
    expect(badge?.get("height")).toBe("2.75rem");
    expect(badge?.get("border-radius")).toBe("var(--radius-pill)");
    expect(badge?.get("background-color")).toBe("var(--color-paper)");
    expect(badge?.get("border")).toBe("var(--border-width) solid var(--color-field-border)");
    expect(badge?.get("position")).toBe("absolute");
    expect(badge?.has("right")).toBe(true);
    expect(badge?.has("bottom")).toBe(true);
    expect(rulesOf(ENLARGE, ".open")[0]?.get("position")).toBe("relative");
  });

  it("LL-25 the device box is frameless, 18.75 rem high on a phone and 25 rem high from the split, with no padding", () => {
    const [phone, wide] = rulesOf(DEVICE, ".box");
    expect(phone?.get("height")).toBe("18.75rem");
    expect(wide?.get("height")).toBe("25rem");
    expect(phone?.get("width")).toBe("100%");
    for (const rule of [phone, wide]) {
      expect(rule?.has("padding")).toBe(false);
      expect(rule?.has("border")).toBe(false);
      expect(rule?.has("border-radius")).toBe(false);
      expect(rule?.has("background-color")).toBe(false);
    }
    expect(
      parseRules(DEVICE).some((rule) =>
        [...rule.declarations.keys()].some((name) => name.startsWith("padding")),
      ),
    ).toBe(false);
  });

  it("LL-25 the soft surface of the device box goes once the picture is on screen and stays while it loads or failed", () => {
    expect(rulesOf(DEVICE, '.box [data-loaded="true"]')[0]?.get("background-color")).toBe(
      "transparent",
    );
    expect(rulesOf(LAZY, ".box")[0]?.get("background-color")).toBe("var(--color-soft)");
  });

  it("LL-25 the lower edge of a device picture sits on the lower edge of its box: object-position bottom with two classes", () => {
    expect(rulesOf(DEVICE, ".box .image")[0]?.get("object-position")).toBe("bottom");
    // The whole picture stays visible: contain, never cover (the journey reads the computed value too).
    expect(rulesOf(LAZY, ".image")[0]?.get("object-fit")).toBe("contain");
    expect(DEVICE).not.toMatch(/object-fit/u);
  });

  it("LN-24 the picture in the dialog is at most as high as the window leaves room for, and the dialog is as wide as the picture", () => {
    expect(rulesOf(DIALOG, "dialog.surface")[0]?.get("width")).toBe("fit-content");
    expect(rulesOf(DIALOG, "dialog.surface")[0]?.get("max-width")).toBe("100%");
    expect(rulesOf(DIALOG, ".image")[0]?.get("max-height")).toBe("calc(100vh - 9rem)");
    expect(rulesOf(DIALOG, ".image")[0]?.get("max-width")).toBe("100%");
  });
});
