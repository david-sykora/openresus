import { Route, Router } from "@solidjs/router";
import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { SessionCodeSchema } from "@openresus/protocol";

import { TranslatorContext } from "../i18n/translator-context.js";
import { deviceSourceOfId } from "../landing/pictures.js";
import { preloadCatalogues } from "../routes/route.test-support.js";
import { parseRules } from "../styles/css-rules.test-support.js";
import { createTestDevice } from "./device.test-support.js";
import PAGE from "./DevicePickerPage.module.css?raw";
import { PICKER_BAND_SIZES } from "./picker-picture.js";
import { PickerRow } from "./PickerRow.js";
import ROW from "./PickerRow.module.css?raw";

import type { PickerDevice } from "./picker-outcome.js";

/** The declarations of every rule with this selector, in file order: the base rule first, then the `--split` one. */
function rulesOf(css: string, selector: string): readonly ReadonlyMap<string, string>[] {
  return parseRules(css)
    .filter((rule) => rule.selector === selector)
    .map((rule) => rule.declarations);
}

/** The 16 px root of the tokens: a value in rem as pixels. */
function pixels(rem: string | undefined): number {
  return Number.parseFloat(rem ?? "") * 16;
}

const translator = createTranslator({ locale: "en", catalogues });

beforeAll(async () => {
  await preloadCatalogues();
});

afterEach(cleanup);

/** The model of the test device, with its picture of the landing set unless `picture` says otherwise. */
function pickerDevice(overrides: Partial<PickerDevice> = {}): PickerDevice {
  return {
    definition: createTestDevice().definition,
    kind: "therapy",
    picture: deviceSourceOfId("monitor-l15"),
    missingActions: [],
    ...overrides,
  };
}

/** Renders one card inside a router, as the list of the picker does. */
function renderCard(device: PickerDevice): HTMLElement {
  render(() => (
    <TranslatorContext.Provider value={translator}>
      <Router>
        <Route
          path="*"
          component={() => <PickerRow device={device} code={SessionCodeSchema.parse("AB3K9Q")} />}
        />
      </Router>
    </TranslatorContext.Provider>
  ));
  const card = screen.getByRole("listitem").firstElementChild;
  if (!(card instanceof HTMLElement)) {
    throw new Error("The list item has no card.");
  }
  return card;
}

const LOCKED = pickerDevice({ missingActions: ["defibrillate"] });

describe("the structure of a picker card (MP-28, MP-31, MP-32, MP-33, MP-34)", () => {
  it("MP-28 puts the band before the text row in the card, and the whole card is the link", () => {
    const card = renderCard(pickerDevice());
    expect(card.tagName).toBe("A");
    expect(card.getAttribute("href")).toBe("/d/AB3K9Q/monitor-l15");
    expect(card.children).toHaveLength(2);
    const [band, body] = Array.from(card.children);
    expect(band?.className).toContain("band");
    expect(band?.querySelector("img")).not.toBeNull();
    expect(body?.className).toContain("body");
    expect(body?.textContent).toBe("OpenResusMonitor / defibrillator");
    expect(body?.querySelector("svg")?.getAttribute("data-icon")).toBe("chevron-right");
    expect(card.querySelectorAll("a, button")).toHaveLength(0);
  });

  it("MP-31 gives the picture the 640 and 1280 px files, the sizes of the band, the intrinsic size and lazy async loading", () => {
    const card = renderCard(pickerDevice());
    const image = card.querySelector("img");
    expect(image?.getAttribute("srcset")).toMatch(
      /monitor-l15-device-640\S*\.webp 640w, \S*monitor-l15-device-1280\S*\.webp 1280w$/u,
    );
    expect(image?.getAttribute("sizes")).toBe(PICKER_BAND_SIZES);
    expect(image?.getAttribute("width")).toBe("1280");
    expect(image?.getAttribute("height")).toBe("798");
    expect(image?.getAttribute("loading")).toBe("lazy");
    expect(image?.getAttribute("decoding")).toBe("async");
    expect(image?.getAttribute("srcset")).not.toContain("1800");
  });

  it("MP-32 draws the picture as decoration: an empty alt, not in the tree, and the name and description of the row unchanged by it", () => {
    const card = renderCard(pickerDevice());
    expect(card.querySelector("img")?.getAttribute("alt")).toBe("");
    expect(screen.queryByRole("img")).toBeNull();
    const link = screen.getByRole("link", { name: "OpenResus" });
    expect(link).toBe(card);
    const description = document.getElementById(link.getAttribute("aria-describedby") ?? "");
    expect(description?.textContent).toBe("Monitor / defibrillator");
    expect(link.getAttribute("aria-labelledby")).not.toBeNull();
  });

  it("MP-33 keeps the band and the picture in a locked card, with the group, the lock, the reason and no link", () => {
    const card = renderCard(LOCKED);
    expect(card.getAttribute("role")).toBe("group");
    expect(card.getAttribute("aria-disabled")).toBe("true");
    expect(card.getAttribute("tabindex")).toBe("0");
    expect(card.className).toContain("locked");
    expect(card.children[0]?.className).toContain("band");
    expect(card.querySelector("img")?.getAttribute("alt")).toBe("");
    expect(card.querySelector("svg")?.getAttribute("data-icon")).toBe("lock");
    expect(card.textContent).toContain("Not available with the chosen scenario");
    expect(screen.queryByRole("link")).toBeNull();
    const group = screen.getByRole("group", { name: "OpenResus" });
    const described = (group.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent);
    expect(described[0]).toBe("Monitor / defibrillator");
    expect(described[1]).toContain("defibrillation");
  });

  it("MP-34 draws a model without a picture as a plain row: no band, no image, the text row first", () => {
    const card = renderCard(pickerDevice({ picture: undefined }));
    expect(card.children).toHaveLength(1);
    expect(card.children[0]?.className).toContain("body");
    expect(card.querySelector("img")).toBeNull();
    expect(card.textContent).toBe("OpenResusMonitor / defibrillator");
  });

  it("MP-34 draws a locked model without a picture without a band, with its lock and reason", () => {
    const card = renderCard(pickerDevice({ picture: undefined, missingActions: ["defibrillate"] }));
    expect(card.querySelector("img")).toBeNull();
    expect(card.children).toHaveLength(1);
    expect(card.querySelector("svg")?.getAttribute("data-icon")).toBe("lock");
  });
});

describe("the look of a picker card (MP-28, MP-29, MP-30, MP-33)", () => {
  it("MP-28 makes the card a column that clips its band to the corners, with its frame, corners and fill", () => {
    const row = rulesOf(ROW, ".row")[0];
    expect(row?.get("flex-direction")).toBe("column");
    expect(row?.get("overflow")).toBe("hidden");
    expect(row?.get("border")).toBe("0.125rem solid var(--color-ink)");
    expect(row?.get("border-radius")).toBe("var(--radius-sm)");
    expect(row?.get("background-color")).toBe("var(--color-paper)");
    expect(rulesOf(ROW, ".locked")[0]?.get("border-color")).toBe("var(--color-hairline)");
  });

  it("MP-29 gives the band the soft surface, a hairline under it and the same height for every model: 160 px, from the split 216 px", () => {
    const [phone, split] = rulesOf(ROW, ".band");
    expect(phone?.get("background-color")).toBe("var(--color-soft)");
    expect(phone?.get("border-bottom")).toBe("var(--border-width) solid var(--color-hairline)");
    expect(phone?.get("box-sizing")).toBe("border-box");
    expect(phone?.get("flex")).toBe("none");
    expect(pixels(phone?.get("height"))).toBe(160);
    expect(pixels(split?.get("height"))).toBe(216);
  });

  it("MP-29 pads the band 16 px 20 px 0 on a phone and 20 px 28 px 0 from the split", () => {
    const [phone, split] = rulesOf(ROW, ".band");
    expect(phone?.get("padding")).toBe("1rem 1.25rem 0");
    expect(split?.get("padding")).toBe("1.25rem 1.75rem 0");
  });

  it("MP-29 contains the picture and stands it on the lower edge of the band", () => {
    expect(rulesOf(ROW, ".band .picture")[0]?.get("object-position")).toBe("bottom");
  });

  it("MP-30 pads the text row 12 px 16 px 14 px with a 12 px gap on a phone and 16 px 20 px 18 px with a 16 px gap from the split", () => {
    const [phone, split] = rulesOf(ROW, ".body");
    expect(phone?.get("gap")).toBe("var(--app-space-3)");
    expect(split?.get("gap")).toBe("var(--app-space-4)");
    const [underPhone, underSplit] = rulesOf(ROW, ".band + .body");
    expect(underPhone?.get("padding")).toBe("0.75rem var(--app-space-4) 0.875rem");
    expect(underSplit?.get("padding")).toBe("var(--app-space-4) 1.25rem 1.125rem");
  });

  it("MP-30 gives the name of a card with a band a line height of 1.25 and leaves the name of a row without a band as it was", () => {
    expect(rulesOf(ROW, ".band + .body .name")[0]?.get("line-height")).toBe("1.25");
    expect(rulesOf(ROW, ".name")[0]?.get("line-height")).toBeUndefined();
  });

  it("MP-30 lets the text row take the height of a taller neighbour and keeps its content centred", () => {
    const body = rulesOf(ROW, ".body")[0];
    expect(body?.get("flex")).toBe("1");
    expect(body?.get("align-items")).toBe("center");
    expect(body?.get("min-width")).toBe("0");
  });

  it("MP-30 sizes the icons 20 px on a phone and 24 px from the split", () => {
    expect(pixels(rulesOf(ROW, ".icon")[0]?.get("width"))).toBe(20);
    expect(pixels(rulesOf(ROW, ".icon")[1]?.get("width"))).toBe(24);
  });

  it("MP-33 greys the picture of a locked card and makes it faint once it is loaded", () => {
    expect(rulesOf(ROW, ".locked .picture")[0]?.get("filter")).toBe("grayscale(1)");
    expect(rulesOf(ROW, '.locked [data-loaded="true"] .picture')[0]?.get("opacity")).toBe("0.4");
  });
});

describe("the look of a picker row (MP-22, MP-23, MP-24)", () => {
  it("MP-23 keeps a row at least 76 px high on a phone and 104 px from the split, far above 56 px", () => {
    const [phone, split] = rulesOf(ROW, ".row");
    expect(pixels(phone?.get("min-height"))).toBe(76);
    expect(pixels(split?.get("min-height"))).toBe(104);
    expect(pixels(phone?.get("min-height"))).toBeGreaterThanOrEqual(56);
  });

  it("MP-23 stretches the two rows of a line to the same height and lets a long text wrap inside its row", () => {
    expect(rulesOf(ROW, ".item")[0]?.get("display")).toBe("flex");
    expect(rulesOf(ROW, ".row")[0]?.get("flex")).toBe("1");
    expect(rulesOf(ROW, ".row")[0]?.get("min-width")).toBe("0");
    expect(rulesOf(ROW, ".text")[0]?.get("min-width")).toBe("0");
    expect(rulesOf(ROW, ".name")[0]?.get("overflow-wrap")).toBe("anywhere");
    expect(rulesOf(ROW, ".kind, .reason")[0]?.get("overflow-wrap")).toBe("anywhere");
  });

  it("MP-22 draws an enabled row with a 2 px border in the text colour and no fill that changes", () => {
    const row = rulesOf(ROW, ".row")[0];
    expect(row?.get("border")).toBe("0.125rem solid var(--color-ink)");
    expect(row?.get("border-radius")).toBe("var(--radius-sm)");
    expect(row?.get("background-color")).toBe("var(--color-paper)");
    expect(ROW).not.toContain(":hover");
  });

  it("MP-22 shows the focus ring of the paper controls: 3 px in the text colour", () => {
    const focus = rulesOf(ROW, ".row:focus-visible")[0];
    expect(focus?.get("outline")).toBe("var(--focus-ring-width) solid var(--color-ink)");
  });

  it("MP-24 draws a locked row with the hairline colour instead of the text colour", () => {
    expect(rulesOf(ROW, ".locked")[0]?.get("border-color")).toBe("var(--color-hairline)");
    expect(rulesOf(ROW, ".reason")[0]?.get("margin-top")).toBeDefined();
    expect(rulesOf(ROW, ".kind, .reason")[0]?.get("color")).toBe("var(--color-ink-muted)");
  });

  it("MP-22 sizes the name at the heading token (18 px) and the kind at the small token, and from the split at 22 and 16 px", () => {
    expect(rulesOf(ROW, ".name")[0]?.get("font-size")).toBe("var(--font-size-heading)");
    expect(rulesOf(ROW, ".name")[0]?.get("font-weight")).toBe("700");
    expect(rulesOf(ROW, ".kind, .reason")[0]?.get("font-size")).toBe("var(--font-size-small)");
    expect(pixels(rulesOf(ROW, ".name")[1]?.get("font-size"))).toBe(22);
    expect(rulesOf(ROW, ".kind, .reason")[1]?.get("font-size")).toBe("var(--font-size-body)");
  });
});

describe("the layout of the picker page (MP-21, MP-22, MP-23)", () => {
  it("MP-23 centres the column of a phone at most 440 px wide and the block from the split 880 px wide", () => {
    const [phone, split] = rulesOf(PAGE, ".column");
    expect(pixels(phone?.get("max-width"))).toBe(440);
    expect(phone?.get("margin-inline")).toBe("auto");
    expect(pixels(split?.get("max-width"))).toBe(880);
  });

  it("MP-23 lists the rows in one column with 12 px gaps, and in two columns with 16 px gaps from the split", () => {
    const [phone, split] = rulesOf(PAGE, ".devices");
    expect(phone?.get("flex-direction")).toBe("column");
    expect(phone?.get("gap")).toBe("var(--app-space-3)");
    expect(split?.get("grid-template-columns")).toBe("repeat(2, minmax(0, 1fr))");
    expect(split?.get("gap")).toBe("var(--app-space-4)");
  });

  it("SX-81 sets the code in the monospaced font at 17 px, 600, with a letter spacing of 0.12 em in the text colour, UI-33", () => {
    const code = rulesOf(PAGE, ".code")[0];
    expect(code?.get("font-family")).toBe("var(--font-mono)");
    expect(pixels(code?.get("font-size"))).toBe(17);
    expect(code?.get("font-weight")).toBe("600");
    expect(code?.get("letter-spacing")).toBe("0.12em");
    expect(code?.get("color")).toBe("var(--color-ink)");
  });

  it("SX-81 sets the line Training at 15 px, muted and baseline aligned, the heading 24 px under the header and the list 24 px under the line", () => {
    const training = rulesOf(PAGE, ".training")[0];
    expect(pixels(training?.get("font-size"))).toBe(15);
    expect(training?.get("color")).toBe("var(--color-ink-muted)");
    expect(training?.get("align-items")).toBe("baseline");
    expect(training?.get("margin")).toBe("var(--app-space-2) 0 0");
    expect(rulesOf(PAGE, ".head")[0]?.get("margin-top")).toBe("var(--app-space-5)");
    expect(rulesOf(PAGE, ".devices")[0]?.get("margin")).toBe("var(--app-space-5) 0 0");
  });

  it("SX-81 SX-82 sets the heading at 26 px on a phone and 32 px from the split, with a hairline under the head", () => {
    expect(pixels(rulesOf(PAGE, ".title")[0]?.get("font-size"))).toBe(26);
    expect(rulesOf(PAGE, ".title")[0]?.get("line-height")).toBe("1.15");
    expect(rulesOf(PAGE, ".title")[1]?.get("font-size")).toBe("var(--font-size-display)");
    expect(rulesOf(PAGE, ".head")[1]?.get("border-bottom")).toBe(
      "var(--border-width) solid var(--color-hairline)",
    );
  });

  it("SX-82 has no code box and no lead in the styles any more", () => {
    expect(PAGE).not.toContain(".codeBox");
    expect(PAGE).not.toContain(".lead");
    expect(PAGE).not.toContain(".codeLabel");
  });

  it("MP-20 paints the page with the paper and ink tokens of the viewer's theme, not a fixed dark", () => {
    const page = rulesOf(PAGE, ".page")[0];
    expect(page?.get("background-color")).toBe("var(--color-paper)");
    expect(page?.get("color")).toBe("var(--color-ink)");
    expect(page?.get("overflow")).toBe("auto");
  });
});
