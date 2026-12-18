import { expect, test } from "../fixtures/test.js";
import { DevUiPage } from "../pages/dev-ui.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { FIXED_SESSION_CODE, FIXED_SESSION_ID } from "../support/fixed-secure-random.js";

import type { ThemeName } from "../pages/theme.page.js";
import type { Locator, Page } from "@playwright/test";

const PHONE = { width: 390, height: 844 } as const;
const SMALL_PHONE = { width: 360, height: 740 } as const;
const COMPACT = { width: 1180, height: 820 } as const;
const THEMES: readonly ThemeName[] = ["light", "dark"];

/** Sizes of the paper components in CSS pixels (LK-02..LK-05). */
const INK_HEIGHT_PX = 56;
const CODE_HEIGHT_PX = 56;
const CHOICE_PHONE_PX = 48;
const CHOICE_WIDE_PX = 44;
const HEADER_HEIGHT_PX = 60;
const TARGET_MIN_PX = 44;

/** The tab stops of the paper section in reading order: the names the page object reads (LK-11). */
const PAPER_TAB_ORDER: readonly string[] = [
  "Join",
  "Join, focus",
  "Training code (empty)",
  "Training code (filled)",
  "Training code (invalid)",
  "Model A",
  "Plan",
  "About the app",
  "Open details",
  "How it works",
  "How it works, open",
  "Split toggle",
  "Open adaptive dialog",
];

/** The part of a bounding box that the checks read. */
interface SizedBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The box of a locator that is on the page. */
async function boxOf(locator: Locator): Promise<SizedBox> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element has no box");
  }
  return box;
}

test.describe("component gallery", () => {
  test("the gallery has no WCAG 2.2 AA violations, Tab reaches the controls, and Escape closes overlays", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await gallery.open();
    await expectNoAxeViolations(page);

    const names = await gallery.tabNames();
    for (const name of ["Continue", "Back", "Details", "Delete", "More", "Language"]) {
      expect(names).toContain(name);
    }

    const openDialog = page.getByRole("button", { name: "Open dialog", exact: true });
    await openDialog.click();
    await expect(page.getByRole("dialog", { name: "Dialog" })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Dialog" })).toBeHidden();
    await expect(openDialog).toBeFocused();

    const openSheet = page.getByRole("button", { name: "Open sheet", exact: true });
    await openSheet.click();
    await expect(page.getByRole("dialog", { name: "Sheet" })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(openSheet).toBeFocused();

    const more = page.getByRole("button", { name: "More", exact: true });
    await more.click();
    await expect(page.getByRole("menuitem", { name: "End training" })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toBeHidden();
    await expect(more).toBeFocused();
  });

  test("the language choice survives a reload", async ({ page }) => {
    const gallery = new DevUiPage(page);
    await gallery.open();
    await page.getByLabel("Language").selectOption("cs");
    await expect(page.getByRole("heading", { name: "Galerie komponent" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Galerie komponent" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "cs");
  });

  test("two sessions share the fixed code, id and instructor token", async ({
    serverControl,
    session,
  }) => {
    const again = await serverControl.createSession();
    expect(session.sessionCode).toBe(FIXED_SESSION_CODE);
    expect(session.sessionId).toBe(FIXED_SESSION_ID);
    expect(again.sessionCode).toBe(session.sessionCode);
    expect(again.sessionId).toBe(session.sessionId);
    expect(again.instructorToken).toBe(session.instructorToken);
  });
});

/** The heights of every element a locator matches, in CSS pixels. */
async function heightsOf(locator: Locator): Promise<readonly number[]> {
  const heights: number[] = [];
  for (const element of await locator.all()) {
    heights.push((await boxOf(element)).height);
  }
  return heights;
}

/** Whether the focus ring of the element is 3 px wide, 2 px off and in the ink colour (LK-11). */
async function ringOf(locator: Locator): Promise<readonly string[]> {
  return locator.evaluate((element: Element): string[] => {
    const style = getComputedStyle(element);
    return [style.outlineWidth, style.outlineStyle, style.outlineOffset, style.outlineColor];
  });
}

/** Moves the focus to the element with the keyboard, so that `:focus-visible` applies. */
async function focusWithKeyboard(page: Page, locator: Locator): Promise<void> {
  await locator.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(locator).toBeFocused();
}

test.describe("paper components in the gallery", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
  });

  test("LK-02 LK-03 LK-04 the ink button and the code field are 56 px high and the options 48 px below --split and 44 px from it", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    for (const [size, choice] of [
      [PHONE, CHOICE_PHONE_PX],
      [COMPACT, CHOICE_WIDE_PX],
    ] as const) {
      await page.setViewportSize(size);
      await gallery.open();
      for (const name of ["Join", "Join, focus", "Creating training…", "Join, disabled"]) {
        expect((await boxOf(gallery.inkButton(name))).height, name).toBe(INK_HEIGHT_PX);
      }
      for (const label of [
        "Training code (empty)",
        "Training code (filled)",
        "Training code (invalid)",
      ]) {
        expect((await boxOf(gallery.codeField(label))).height, label).toBe(CODE_HEIGHT_PX);
      }
      expect(await heightsOf(gallery.choiceOptions("Monitor model"))).toEqual([
        choice,
        choice,
        choice,
        choice,
      ]);
      expect(await heightsOf(gallery.choiceOptions("Panel view"))).toEqual([
        choice,
        choice,
        choice,
      ]);
    }
  });

  test("LK-02 LK-03 the ink button and the code field have the paper colours and borders in the light theme", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(PHONE);
    await gallery.open();
    const ink = gallery.inkButton("Join");
    await expect(ink).toHaveCSS("background-color", "rgb(17, 17, 17)");
    await expect(ink).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(ink).toHaveCSS("border-top-width", "0px");
    await expect(ink).toHaveCSS("border-radius", "8px");
    const busy = gallery.inkButton("Creating training…");
    await expect(busy).toBeDisabled();
    await expect(busy).toHaveAttribute("aria-busy", "true");
    await expect(busy).toHaveCSS("border-top-width", "2px");
    await expect(busy).toHaveCSS("background-color", "rgb(243, 244, 246)");
    await expect(gallery.inkButton("Join, disabled")).not.toHaveAttribute("aria-busy", "true");
    const filled = gallery.codeField("Training code (filled)");
    await expect(filled).toHaveCSS("border-top-width", "2px");
    await expect(filled).toHaveCSS("border-top-color", "rgb(107, 114, 128)");
    await expect(filled).toHaveCSS("font-size", "26px");
    await expect(filled).toHaveCSS("letter-spacing", "4.68px");
    const invalid = gallery.codeField("Training code (invalid)");
    await expect(invalid).toHaveAttribute("aria-invalid", "true");
    await expect(invalid).toHaveCSS("border-top-width", "3px");
    await expect(invalid).toHaveCSS("border-top-color", "rgb(180, 35, 24)");
    await expect(
      page.getByRole("alert").filter({ hasText: "No training has this code." }),
    ).toBeVisible();
    await expect(invalid).toHaveAccessibleDescription("No training has this code.");
  });

  test("LK-04 the choice group shows the chosen option filled with a check, moves with the arrow keys and skips the disabled one", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(PHONE);
    await gallery.open();
    const options = gallery.choiceOptions("Monitor model");
    await expect(options.nth(0)).toHaveAttribute("aria-checked", "true");
    await expect(options.nth(0)).toHaveCSS("background-color", "rgb(17, 17, 17)");
    await expect(options.nth(0).locator("svg[data-icon='check']")).toHaveCount(1);
    await expect(options.nth(1)).toBeDisabled();
    await options.nth(0).focus();
    await page.keyboard.press("ArrowRight");
    await expect(options.nth(2)).toBeFocused();
    await expect(options.nth(2)).toHaveAttribute("aria-checked", "true");
    await expect(options.nth(0)).toHaveAttribute("aria-checked", "false");
    await page.keyboard.press("End");
    await expect(options.nth(3)).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(options.nth(0)).toBeFocused();
  });

  test("LL-41 LK-05 the plain header is 60 px high on one line at 360 px with Ukrainian chosen, with the logo tile before the name, no bar and no hairline", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    for (const size of [SMALL_PHONE, PHONE, { width: 1280, height: 800 }]) {
      await page.setViewportSize(size);
      await gallery.open();
      await gallery.languageSelect().selectOption("uk");
      await expect(page.locator("html")).toHaveAttribute("lang", "uk");
      const header = gallery.header();
      const box = await boxOf(header);
      expect(box.height, String(size.width)).toBe(HEADER_HEIGHT_PX);
      await expect(header).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(header).toHaveCSS("border-bottom-width", "0px");
      await expect(header.locator("svg[data-icon='logo']")).toHaveCount(1);
      const logo = await boxOf(header.locator("svg[data-icon='logo']"));
      const name = await boxOf(header.getByText("OpenResus", { exact: true }));
      expect(logo.x + logo.width, "the logo is before the name").toBeLessThanOrEqual(name.x);
      const select = await boxOf(gallery.languageSelect());
      const theme = await boxOf(header.getByRole("button"));
      expect(name.height, "the name is one line").toBeLessThan(40);
      expect(select.height).toBe(TARGET_MIN_PX);
      expect(theme.width).toBe(TARGET_MIN_PX);
      expect(theme.height).toBe(TARGET_MIN_PX);
      expect(name.x + name.width, "the name ends before the select").toBeLessThanOrEqual(select.x);
      expect(select.x + select.width).toBeLessThanOrEqual(theme.x);
      expect(theme.x + theme.width).toBeLessThanOrEqual(box.x + box.width);
      expect(await header.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
        true,
      );
    }
  });

  test("LK-09 the adaptive dialog is a bottom sheet at 390 px and a centred dialog of at most 30 rem at 1180 px, and closes with Esc, the close action and a click outside", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(PHONE);
    await gallery.open();
    await gallery.adaptiveOpener().click();
    const sheet = await boxOf(gallery.adaptiveDialog());
    expect(sheet.x).toBe(0);
    expect(sheet.width).toBe(PHONE.width);
    expect(sheet.y + sheet.height).toBe(PHONE.height);
    await expect(gallery.adaptiveDialog()).toHaveCSS("border-top-left-radius", "16px");
    await expect(gallery.adaptiveDialog()).toHaveCSS("border-bottom-left-radius", "0px");
    await page.keyboard.press("Escape");
    await expect(gallery.adaptiveDialog()).toBeHidden();
    await expect(gallery.adaptiveOpener()).toBeFocused();

    await page.setViewportSize(COMPACT);
    await gallery.adaptiveOpener().click();
    const centred = await boxOf(gallery.adaptiveDialog());
    expect(centred.width).toBeLessThanOrEqual(480);
    expect(Math.abs(centred.x + centred.width / 2 - COMPACT.width / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(centred.y + centred.height / 2 - COMPACT.height / 2)).toBeLessThanOrEqual(1);
    await expect(gallery.adaptiveDialog()).toHaveCSS("border-bottom-left-radius", "16px");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(gallery.adaptiveDialog()).toBeHidden();
    await expect(gallery.adaptiveOpener()).toBeFocused();

    await gallery.adaptiveOpener().click();
    await page.mouse.click(5, 5);
    await expect(gallery.adaptiveDialog()).toBeHidden();
    await expect(gallery.adaptiveOpener()).toBeFocused();
  });

  test("LK-12 the busy ink button without a spinner is disabled, 56 px high and has no spinner, and the split disclosure opens its region with Enter and Space and keeps the focus", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    for (const size of [PHONE, COMPACT]) {
      await page.setViewportSize(size);
      await gallery.open();
      const busy = gallery.busyPlainInkButton();
      await expect(busy).toBeDisabled();
      await expect(busy).toHaveAttribute("aria-busy", "true");
      await expect(busy.locator("svg")).toHaveCount(0);
      expect((await boxOf(busy)).height).toBe(INK_HEIGHT_PX);
      await expect(gallery.inkButton("Creating training…").locator("svg")).toHaveCount(1);
    }
    const toggle = gallery.splitToggle();
    const region = gallery.splitRegion();
    await expect(toggle).toHaveAttribute("aria-controls", "paper-disclosure-split");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(region).toBeHidden();
    await expect(region).toHaveCount(1);
    await expect(region.getByText("Four short steps explain the training.")).toHaveCount(0);
    await expect(page.getByText("The content shows below this line.")).toBeVisible();
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(region.getByText("Four short steps explain the training.")).toBeVisible();
    await expect(toggle).toBeFocused();
    await page.keyboard.press("Space");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(region).toBeHidden();
    await expect(region.getByText("Four short steps explain the training.")).toHaveCount(0);
    await expect(toggle).toBeFocused();
  });

  test("LK-11 every new control is reached with Tab in reading order, shows the 3 px ink ring on keyboard focus and is at least 44 px", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(COMPACT);
    await gallery.open();
    await expect(gallery.adaptiveOpener()).toBeVisible();
    const names = await gallery.tabNames();
    expect(names.filter((name) => PAPER_TAB_ORDER.includes(name))).toEqual(PAPER_TAB_ORDER);
    const controls = [
      gallery.inkButton("Join"),
      gallery.codeField("Training code (empty)"),
      gallery.choiceOptions("Monitor model").first(),
      page.getByRole("button", { name: "About the app", exact: true }),
      page.getByRole("button", { name: "How it works", exact: true }),
      gallery.languageSelect(),
      gallery.themeButton(),
    ];
    for (const control of controls) {
      await focusWithKeyboard(page, control);
      expect(await ringOf(control)).toEqual(["3px", "solid", "2px", "rgb(17, 17, 17)"]);
      const box = await boxOf(control);
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(TARGET_MIN_PX);
    }
  });

  for (const name of THEMES) {
    test(`LK-11 the gallery with the paper section has no WCAG violations in the ${name} theme, also with the adaptive dialog open`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: name });
      const gallery = new DevUiPage(page);
      for (const size of [PHONE, COMPACT]) {
        await page.setViewportSize(size);
        await gallery.open();
        await expect(page.locator("html")).toHaveAttribute("data-theme", name);
        await expectNoAxeViolations(page);
        await gallery.adaptiveOpener().click();
        await expect(gallery.adaptiveDialog()).toBeVisible();
        await expectNoAxeViolations(page);
      }
    });
  }
});

/** Sizes of the run-screen blocks in CSS pixels (MX-02..MX-07). */
const FADER_TRACK_MIN_PX = 80;
const FADER_HORIZONTAL_TRACK_PX = 24;
const TOAST_MAX_WIDTH_PX = 576;
const PANEL_WIDTH_PX = 620;
const COMPACT_ICON_PX = { width: 32, height: 28 } as const;
const PORTRAIT = { width: 820, height: 1180 } as const;

/** The accessible names of the samples, in the English catalogue. */
const VERTICAL_FADERS = [
  "Vertical fader, sent",
  "Vertical fader, draft",
  "Vertical fader, trend",
  "Vertical fader, disabled",
] as const;
const HORIZONTAL_FADERS = [
  "Horizontal fader, sent",
  "Horizontal fader, draft",
  "Horizontal fader, trend",
  "Horizontal fader, disabled",
] as const;

/** The used size of a pseudo element of the element: the target a pseudo element makes (MX-07). */
async function pseudoSizeOf(locator: Locator): Promise<readonly string[]> {
  return locator.evaluate((element: Element): string[] => {
    const style = getComputedStyle(element, "::after");
    return [style.width, style.height];
  });
}

test.describe("run-screen blocks in the gallery", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
  });

  test("MX-02 a vertical track is never below 80 px, also in a container of 60 px, and a horizontal track is 24 px high in a hit area of 44 px", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    for (const size of [PHONE, COMPACT]) {
      await page.setViewportSize(size);
      await gallery.open();
      for (const name of VERTICAL_FADERS) {
        expect((await boxOf(gallery.faderTrack(name))).height, name).toBeGreaterThanOrEqual(
          FADER_TRACK_MIN_PX,
        );
      }
      const short = gallery.faderTrack("Fader in a short container");
      expect((await boxOf(short)).height).toBe(FADER_TRACK_MIN_PX);
      for (const name of HORIZONTAL_FADERS) {
        expect((await boxOf(gallery.faderTrack(name))).height, name).toBe(
          FADER_HORIZONTAL_TRACK_PX,
        );
        expect((await boxOf(gallery.fader(name))).height, name).toBeGreaterThanOrEqual(
          TARGET_MIN_PX,
        );
      }
    }
  });

  test("MX-02 the labels sit at the ends: max on top and min below a vertical track, min left and max right of a horizontal one", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(COMPACT);
    await gallery.open();
    const vertical = gallery.fader("Vertical fader, sent");
    const track = await boxOf(gallery.faderTrack("Vertical fader, sent"));
    const top = await boxOf(vertical.locator("xpath=..").locator("[data-end='max']"));
    const bottom = await boxOf(vertical.locator("xpath=..").locator("[data-end='min']"));
    expect(top.y + top.height).toBeLessThanOrEqual(track.y);
    expect(bottom.y).toBeGreaterThanOrEqual(track.y + track.height);
    await expect(vertical.locator("xpath=..").locator("[data-end='max']")).toHaveText("300");
    await expect(vertical.locator("xpath=..").locator("[data-end='min']")).toHaveText("0");
    await expect(vertical.locator("xpath=..").locator("[data-end='max']")).toHaveCSS(
      "font-family",
      /mono/u,
    );

    const horizontal = gallery.fader("Horizontal fader, sent");
    const bar = await boxOf(gallery.faderTrack("Horizontal fader, sent"));
    const left = await boxOf(horizontal.locator("xpath=..").locator("[data-end='min']"));
    const right = await boxOf(horizontal.locator("xpath=..").locator("[data-end='max']"));
    expect(left.x + left.width).toBeLessThanOrEqual(bar.x);
    expect(right.x).toBeGreaterThanOrEqual(bar.x + bar.width);
  });

  test("MX-02 the fill is ink for sent, warn for draft and trend and muted when disabled, and a disabled fader is aria-disabled", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(COMPACT);
    await gallery.open();
    for (const group of [VERTICAL_FADERS, HORIZONTAL_FADERS]) {
      const [sent, draft, trend, disabled] = group;
      await expect(gallery.faderFill(sent)).toHaveCSS("background-color", "rgb(17, 17, 17)");
      await expect(gallery.faderFill(draft)).toHaveCSS("background-color", "rgb(138, 90, 0)");
      await expect(gallery.faderFill(trend)).toHaveCSS("background-color", "rgb(138, 90, 0)");
      await expect(gallery.faderFill(disabled)).toHaveCSS("background-color", "rgb(209, 213, 219)");
      await expect(gallery.fader(disabled)).toHaveAttribute("aria-disabled", "true");
      await expect(gallery.fader(sent)).not.toHaveAttribute("aria-disabled", "true");
    }
    await expect(gallery.faderTrack("Vertical fader, sent")).toHaveCSS("border-top-width", "1px");
  });

  test("MX-01 a press on the track sets the value there, a drag follows the pointer and a key moves one step; a disabled fader does not move", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(COMPACT);
    await gallery.open();
    const fader = gallery.fader("Vertical fader, sent");
    await fader.scrollIntoViewIfNeeded();
    const track = await boxOf(gallery.faderTrack("Vertical fader, sent"));
    const centreX = track.x + track.width / 2;
    await page.mouse.move(centreX, track.y + track.height - 1);
    await page.mouse.down();
    expect(Number(await fader.getAttribute("aria-valuenow"))).toBeLessThanOrEqual(2);
    await page.mouse.move(centreX, track.y + track.height / 2, { steps: 4 });
    const middle = Number(await fader.getAttribute("aria-valuenow"));
    expect(Math.abs(middle - 150)).toBeLessThanOrEqual(3);
    await page.mouse.move(centreX, track.y - 400, { steps: 4 });
    await expect(fader).toHaveAttribute("aria-valuenow", "300");
    await page.mouse.up();
    await expect(fader).toHaveAttribute("aria-valuenow", "300");
    await page.keyboard.press("ArrowDown");
    await expect(fader).toHaveAttribute("aria-valuenow", "299");
    await page.keyboard.press("PageDown");
    await expect(fader).toHaveAttribute("aria-valuenow", "289");
    await page.keyboard.press("Home");
    await expect(fader).toHaveAttribute("aria-valuenow", "0");
    await page.keyboard.press("End");
    await expect(fader).toHaveAttribute("aria-valuenow", "300");

    const horizontal = gallery.fader("Horizontal fader, draft");
    await horizontal.scrollIntoViewIfNeeded();
    const bar = await boxOf(gallery.faderTrack("Horizontal fader, draft"));
    await page.mouse.click(bar.x + bar.width / 4, bar.y + bar.height / 2);
    const quarter = Number(await horizontal.getAttribute("aria-valuenow"));
    expect(Math.abs(quarter - 75)).toBeLessThanOrEqual(3);

    const disabled = gallery.fader("Vertical fader, disabled");
    const before = await disabled.getAttribute("aria-valuenow");
    await disabled.scrollIntoViewIfNeeded();
    const box = await boxOf(gallery.faderTrack("Vertical fader, disabled"));
    await page.mouse.click(box.x + box.width / 2, box.y + 5);
    await expect(disabled).toHaveAttribute("aria-valuenow", before ?? "");
  });

  test("MX-02 keyboard focus draws the 3 px ink ring around the track", async ({ page }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(COMPACT);
    await gallery.open();
    await focusWithKeyboard(page, gallery.fader("Vertical fader, sent"));
    expect(await ringOf(gallery.faderTrack("Vertical fader, sent"))).toEqual([
      "3px",
      "solid",
      "2px",
      "rgb(17, 17, 17)",
    ]);
    await focusWithKeyboard(page, gallery.fader("Horizontal fader, trend"));
    expect(await ringOf(gallery.faderTrack("Horizontal fader, trend"))).toEqual([
      "3px",
      "solid",
      "2px",
      "rgb(17, 17, 17)",
    ]);
  });

  test("MX-115 MX-03 the sensor card draws on in the ok tint with an ok border, off neutral, pending busy and disabled muted, and each state is a word in its description", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(COMPACT);
    await gallery.open();
    const on = gallery.sensorBox("ECG leads");
    await expect(on).toHaveAttribute("data-state", "on");
    await expect(on).toHaveCSS("background-color", "rgb(214, 228, 219)");
    await expect(on).toHaveCSS("border-top-color", "rgb(27, 107, 58)");
    await expect(gallery.sensorSwitch("ECG leads")).toHaveAccessibleDescription("on");
    const off = gallery.sensorBox("Temperature probe");
    await expect(off).toHaveAttribute("data-state", "off");
    await expect(off).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(gallery.sensorSwitch("Temperature probe")).toHaveAccessibleDescription("off");
    const pending = gallery.sensorSwitch("SpO2 sensor");
    await expect(pending).toHaveAttribute("aria-busy", "true");
    await expect(pending).toBeDisabled();
    await expect(pending).toHaveAccessibleDescription("waiting for the answer");
    const disabled = gallery.sensorSwitch("Cuff");
    await expect(disabled).toBeDisabled();
    await expect(gallery.sensorBox("Cuff")).toHaveCSS("background-color", "rgb(243, 244, 246)");
    await expect(disabled).toHaveAccessibleDescription("not available");
    await gallery.sensorSwitch("Temperature probe").click();
    await expect(off).toHaveAttribute("data-state", "on");
    await expect(gallery.sensorSwitch("Temperature probe")).toHaveAccessibleDescription("on");
  });

  test("MX-115 MX-03 the sensor card is 56 px high with a 36 x 20 track and a 16 px knob, the label sits under the track, a long label is cut with an ellipsis and the placeholder is a dashed card of the same size without a control", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(COMPACT);
    await gallery.open();
    const card = await boxOf(gallery.sensorSwitch("ECG leads"));
    expect(card.height).toBe(56);
    await expect(gallery.sensorSwitch("ECG leads")).toHaveCSS("border-top-left-radius", "10px");
    await expect(gallery.sensorSwitch("ECG leads")).toHaveCSS("row-gap", "4px");
    await expect(gallery.sensorSwitch("ECG leads")).toHaveCSS("padding", "6px 4px");
    const track = await boxOf(gallery.sensorSwitch("ECG leads").locator("span").first());
    expect([track.width, track.height]).toEqual([36, 20]);
    const knob = await boxOf(gallery.sensorSwitch("ECG leads").locator("span span").first());
    expect([knob.width, knob.height]).toEqual([16, 16]);
    const label = gallery.sensorBox("ECG leads").locator("span").last();
    const text = await boxOf(label);
    expect(text.y).toBeGreaterThanOrEqual(track.y + track.height);
    expect(Math.abs(text.x + text.width / 2 - (track.x + track.width / 2))).toBeLessThanOrEqual(1);
    await expect(label).toHaveCSS("font-size", "11px");
    const longName = "Capnography sampling line on the left side of the patient";
    const long = gallery.sensorBox(longName).locator("span").last();
    await expect(long).toHaveCSS("text-overflow", "ellipsis");
    expect(await long.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
    await expect(gallery.sensorSwitch(longName)).toBeVisible();
    const placeholder = page.getByText("no sensor", { exact: true }).locator("xpath=..");
    await expect(placeholder).toHaveCSS("border-top-style", "dashed");
    expect((await boxOf(placeholder)).height).toBe(56);
    await expect(placeholder.locator("button, [role='switch'], [tabindex]")).toHaveCount(0);
    expect(await placeholder.evaluate((element) => element.tabIndex)).toBe(-1);
  });

  test("MX-04 every chip is at least 44 px high, the attention chip has a 2 px danger border, the mono chip letter spacing and a long label is cut", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(COMPACT);
    await gallery.open();
    const names = [
      "Monitor",
      "No monitor",
      "MonitorL15 · on",
      "MonitorL15 · lost",
      "AAAAAA",
      "MonitorL15 with a name so long that the chip has to cut it",
    ];
    for (const name of names) {
      const box = await boxOf(gallery.runButton(name));
      expect(box.height, name).toBeGreaterThanOrEqual(TARGET_MIN_PX);
      await expect(gallery.runButton(name)).toHaveCSS("border-top-left-radius", /^\d{3,}/u);
    }
    const attention = gallery.runButton("MonitorL15 · lost");
    await expect(attention).toHaveCSS("border-top-width", "2px");
    await expect(attention).toHaveCSS("border-top-color", "rgb(179, 38, 30)");
    await expect(attention.locator("span").first()).toHaveCSS(
      "background-color",
      "rgb(179, 38, 30)",
    );
    await expect(gallery.runButton("MonitorL15 · on").locator("span").first()).toHaveCSS(
      "background-color",
      "rgb(27, 107, 58)",
    );
    await expect(
      gallery.runButton("MonitorL15 · on").locator("svg[data-icon='chevron-down']"),
    ).toHaveCount(1);
    const mono = gallery.runButton("AAAAAA").locator("span").last();
    await expect(mono).toHaveCSS("font-family", /mono/u);
    await expect(mono).toHaveCSS("letter-spacing", "1.5px");
    const longName = "MonitorL15 with a name so long that the chip has to cut it";
    const long = await boxOf(gallery.runButton(longName));
    expect(long.width).toBeLessThanOrEqual(192);
    const label = gallery.runButton(longName).locator("span").last();
    await expect(label).toHaveCSS("text-overflow", "ellipsis");
    expect(await label.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  });

  test("MX-05 the toast has a 44 px × button, is at most 36 rem wide and is a status or an alert by its tone", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(COMPACT);
    await gallery.open();
    for (const [role, text] of [
      ["status", "Change sent."],
      ["alert", "The training refused the change."],
    ] as const) {
      const toast = page.getByRole(role).filter({ hasText: text }).first();
      await expect(toast).toBeVisible();
      const box = await boxOf(toast);
      expect(box.width).toBeLessThanOrEqual(TOAST_MAX_WIDTH_PX);
      const close = await boxOf(toast.getByRole("button", { name: "Close the message" }));
      expect(close.width).toBe(TARGET_MIN_PX);
      expect(close.height).toBe(TARGET_MIN_PX);
    }
  });

  test("MX-05 the host shows one toast at a time, centred above the bottom of its frame, replaces it by a newer one and closes with the ×", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(COMPACT);
    await gallery.open();
    const stage = gallery.toastStage();
    await expect(stage.getByRole("status")).toHaveCount(0);
    await gallery.runButton("Show toast").click();
    const shown = stage.getByRole("status");
    await expect(shown).toHaveText(/Change sent\./u);
    const frame = await boxOf(stage);
    const box = await boxOf(shown);
    expect(Math.abs(box.x + box.width / 2 - (frame.x + frame.width / 2))).toBeLessThanOrEqual(1);
    expect(frame.y + frame.height - (box.y + box.height)).toBeCloseTo(17, 0);
    await gallery.runButton("Show danger toast").click();
    await expect(stage.getByRole("status")).toHaveCount(0);
    await expect(stage.getByRole("alert")).toHaveCount(1);
    await stage.getByRole("button", { name: "Close the message" }).click();
    await expect(stage.getByRole("alert")).toHaveCount(0);
  });

  test("MX-05 the toast closes itself after five seconds on the clock of the page and not before", async ({
    page,
  }) => {
    await page.clock.install();
    const gallery = new DevUiPage(page);
    await page.setViewportSize(COMPACT);
    await gallery.open();
    await gallery.runButton("Show toast").click();
    const shown = gallery.toastStage().getByRole("status");
    await expect(shown).toBeVisible();
    await page.clock.runFor(4900);
    await expect(shown).toBeVisible();
    await page.clock.runFor(200);
    await expect(shown).toHaveCount(0);
  });

  test("MX-06 the panel is 620 px wide and full height from the right at 1180 and 820 px, covers the window at 390 and 640 px, and closes with Escape and returns focus", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    for (const size of [COMPACT, PORTRAIT]) {
      await page.setViewportSize(size);
      await gallery.open();
      await gallery.runButton("Open panel").click();
      const box = await boxOf(gallery.panel());
      expect(box.width, String(size.width)).toBe(PANEL_WIDTH_PX);
      expect(box.height).toBe(size.height);
      expect(box.x + box.width).toBe(size.width);
      expect(box.y).toBe(0);
      await expect(gallery.panel().getByRole("heading", { name: "Tasks", level: 2 })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(gallery.panel()).toBeHidden();
      await expect(gallery.runButton("Open panel")).toBeFocused();
    }
    for (const size of [PHONE, { width: 640, height: 800 }]) {
      await page.setViewportSize(size);
      await gallery.open();
      await gallery.runButton("Open panel").click();
      const box = await boxOf(gallery.panel());
      expect(box.width, String(size.width)).toBe(size.width);
      expect(box.height).toBe(size.height);
      expect(box.x).toBe(0);
      await page.getByRole("button", { name: "Close panel", exact: true }).click();
      await expect(gallery.panel()).toBeHidden();
      await expect(gallery.runButton("Open panel")).toBeFocused();
    }
    await page.setViewportSize(COMPACT);
    await gallery.open();
    await gallery.runButton("Open panel").click();
    await page.mouse.click(5, 5);
    await expect(gallery.panel()).toBeHidden();
  });

  test("MX-06 the panel never gets wider than the window just above 700 px", async ({ page }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize({ width: 700, height: 800 });
    await gallery.open();
    await gallery.runButton("Open panel").click();
    const box = await boxOf(gallery.panel());
    expect(box.width).toBe(PANEL_WIDTH_PX);
    expect(box.x + box.width).toBe(700);
  });

  test("MX-07 the compact icon button is 32 x 28 px with a target of 44 x 44 px", async ({
    page,
  }) => {
    const gallery = new DevUiPage(page);
    await page.setViewportSize(COMPACT);
    await gallery.open();
    const button = gallery.runButton("Advanced settings of heart rate");
    const box = await boxOf(button);
    expect(box.width).toBe(COMPACT_ICON_PX.width);
    expect(box.height).toBe(COMPACT_ICON_PX.height);
    expect(await pseudoSizeOf(button)).toEqual(["44px", "44px"]);
    await expect(button.locator("svg[data-icon='sliders']")).toHaveAttribute("aria-hidden", "true");
  });

  for (const name of THEMES) {
    test(`MX-08 the run-screen blocks have no WCAG violations in the ${name} theme, also with a toast shown and the panel open`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: name });
      const gallery = new DevUiPage(page);
      for (const size of [PHONE, COMPACT]) {
        await page.setViewportSize(size);
        await gallery.open();
        await expect(page.locator("html")).toHaveAttribute("data-theme", name);
        await gallery.runButton("Show danger toast").click();
        await expect(gallery.toastStage().getByRole("alert")).toBeVisible();
        await expectNoAxeViolations(page);
        await gallery.runButton("Open panel").click();
        await expect(gallery.panel()).toBeVisible();
        await expectNoAxeViolations(page);
      }
    });
  }
});
