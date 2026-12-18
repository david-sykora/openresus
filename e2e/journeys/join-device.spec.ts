import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { pinDeviceClient } from "../pages/control-panel.page.js";
import { DevicePickerPage } from "../pages/device-picker.page.js";
import { LandingPage, PictureDownloads } from "../pages/landing.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { startSession } from "../support/monitor-b8-steps.js";

import type { ServerControl } from "../support/server-control.js";
import type { Locator, Page, Route } from "@playwright/test";

/** How long a device join and a following session:state may take. */
const JOIN_TIMEOUT_MS = 20_000;

const SIZES = [
  { width: 390, height: 844 },
  { width: 1920, height: 1080 },
] as const;

test.describe("join a device from the landing page", () => {
  for (const size of SIZES) {
    test(`landing, the session code and the device picker at ${String(size.width)} x ${String(size.height)}`, async ({
      page,
      session,
    }) => {
      await page.setViewportSize(size);
      await pinDeviceClient(page);
      const landing = new LandingPage(page);
      await landing.open();
      const code = page.getByLabel("Training code");
      await code.fill(` ${session.sessionCode.toLowerCase()} `);
      await expect(code).toHaveValue(session.sessionCode);
      await page.getByRole("button", { name: "Connect" }).click();
      const picker = new DevicePickerPage(page);
      await expect(picker.heading()).toHaveText("Choose a device");
      await expect(picker.trainingLine()).toHaveText(`Training ${session.sessionCode}`);
      expect(new URL(page.url()).pathname).toBe(`/d/${session.sessionCode}`);
      await expect(page.getByRole("link", { name: "MonitorL15" })).toBeVisible();
      await page.getByRole("link", { name: "MonitorL15" }).click();
      await expect(page.getByTestId("screen")).toBeVisible({ timeout: JOIN_TIMEOUT_MS });
      expect(new URL(page.url()).pathname).toBe(`/d/${session.sessionCode}/monitor-l15`);
    });
  }

  test("a code that is too short stays on the landing page with the error under the code row", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await landing.open();
    await page.getByLabel("Training code").fill("ab");
    await page.getByRole("button", { name: "Connect" }).click();
    await expect(page.getByRole("alert")).toHaveText("This is not a valid training code.");
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test("Enter in the code field connects like the button", async ({ page, session }) => {
    const landing = new LandingPage(page);
    await landing.open();
    const code = page.getByLabel("Training code");
    await code.fill(session.sessionCode);
    await code.press("Enter");
    await expect(new DevicePickerPage(page).heading()).toHaveText("Choose a device");
  });
});

/** The smallest phone width the app supports (MP-23) and a common phone size (SX-81). */
const SMALL_PHONE = { width: 360, height: 740 } as const;
const PHONE = { width: 390, height: 844 } as const;

/** A notebook (MP-23, SX-82). */
const NOTEBOOK = { width: 1280, height: 800 } as const;

/** The least height of a row on a phone and from `--split` (SX-81, SX-82), far above the 56 px target. */
const PHONE_ROW_PX = 76;
const DESKTOP_ROW_PX = 104;

/** The heading of the picker on a phone and from `--split` (SX-81, SX-82). */
const PHONE_HEADING_PX = 26;
const DESKTOP_HEADING_PX = 32;

/** The ink and the hairline border of the light theme, as the browser reports them (MP-24). */
const INK_BORDER = "rgb(17, 17, 17)";
const HAIRLINE_BORDER = "rgb(209, 213, 219)";

/** A session that allows every model, with `scenarioId` chosen, and the picker of its code in `language` and `theme`. */
async function openPickerWith(
  page: Page,
  serverControl: ServerControl,
  scenarioId: string,
  language: "en" | "cs" | "uk",
  theme: "light" | "dark" = "light",
): Promise<DevicePickerPage> {
  const started = await startSession(page, serverControl, false);
  await started.instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId }),
  );
  await pinDeviceClient(page);
  const picker = new DevicePickerPage(page);
  await picker.useLanguage(language);
  await new ThemePage(page).useStored(theme);
  await picker.open(started.created.sessionCode);
  await expect(picker.heading()).toBeVisible();
  return picker;
}

/** The vertical gaps between the rows of the list, one after the other (SX-81). */
async function gapsBetween(picker: DevicePickerPage): Promise<readonly number[]> {
  const boxes = await Promise.all(
    (await picker.rows().all()).map(async (row) => picker.boxOf(row)),
  );
  return boxes.slice(1).flatMap((box, index) => {
    const above = boxes.at(index);
    return above === undefined ? [] : [box.y - (above.y + above.height)];
  });
}

/** The gap between the first two rows of a line and the gap under the first row, in the two columns of a desktop (SX-82). */
async function gridGaps(picker: DevicePickerPage): Promise<readonly [number, number]> {
  const [one, two, three] = await Promise.all(
    (await picker.rows().all()).slice(0, 3).map(async (row) => picker.boxOf(row)),
  );
  if (one === undefined || two === undefined || three === undefined) {
    throw new Error("The list has fewer than three rows.");
  }
  return [two.x - (one.x + one.width), three.y - (one.y + one.height)];
}

/** Every row of the list is at least `minimum` px high (SX-81, SX-82). */
async function expectRowsAtLeast(picker: DevicePickerPage, minimum: number): Promise<void> {
  const rows: Locator = picker.rows();
  await expect(rows).toHaveCount(5);
  for (const row of await rows.all()) {
    expect((await picker.sizeOf(row)).height).toBeGreaterThanOrEqual(minimum);
  }
}

test.describe("the participant's picker in the paper look", () => {
  for (const language of ["cs", "uk"] as const) {
    test(`SX-81 MP-23 the picker of a scenario that locks three models has no horizontal scroll at 360 px in ${language}, and every row is at least 76 px high`, async ({
      page,
      serverControl,
    }) => {
      await page.setViewportSize(SMALL_PHONE);
      const picker = await openPickerWith(page, serverControl, "tachycardia-pulse", language);
      await expect(picker.rows()).toHaveCount(5);
      const widths = await picker.widths();
      expect(widths.document).toBe(SMALL_PHONE.width);
      expect(widths.viewport).toBe(SMALL_PHONE.width);
      expect(await picker.scrollsHorizontally()).toBe(false);
      await expectRowsAtLeast(picker, PHONE_ROW_PX);
      // The line "Training <code>" is one line of text.
      const line = await picker.sizeOf(picker.trainingLine());
      expect(line.height).toBeLessThan(32);
    });
  }

  test("SX-81 SX-82 MP-23 the phone layout is one centred column of at most 440 px between 700 and 1100 px, and two columns of rows from 1100 px, five models", async ({
    page,
    serverControl,
  }) => {
    const picker = await openPickerWith(page, serverControl, "stroke", "cs");
    await page.setViewportSize({ width: 900, height: 800 });
    const first = await picker.sizeOf(picker.rows().first());
    expect(first.width).toBeLessThanOrEqual(440);
    expect(await picker.scrollsHorizontally()).toBe(false);
    const rows = await picker.rows().all();
    const tops = await Promise.all(rows.map(async (row) => (await row.boundingBox())?.y ?? 0));
    expect(new Set(tops).size).toBe(5);
    await page.setViewportSize(NOTEBOOK);
    const lefts = await Promise.all(rows.map(async (row) => (await row.boundingBox())?.x ?? 0));
    expect(new Set(lefts).size).toBe(2);
    const block = await picker.sizeOf(picker.models());
    expect(block.width).toBe(880);
  });

  test("SX-82 MP-24 a model the chosen scenario cannot run is a disabled row with a lock and the missing words, as high as its neighbour, reachable by Tab and not activatable", async ({
    page,
    serverControl,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    const picker = await openPickerWith(page, serverControl, "stroke", "cs");
    const locked = picker.lockedRow("MonitorD3");
    await expect(locked).toHaveAttribute("aria-disabled", "true");
    await expect(locked).toContainText("S vybraným scénářem nelze: vyžaduje 12svodové EKG.");
    await expect(picker.link("MonitorD3")).toHaveCount(0);
    await expect(locked.locator("[data-icon='lock']")).toBeVisible();
    await expect(locked).toHaveCSS("border-top-color", HAIRLINE_BORDER);
    await expect(picker.link("MonitorB8")).toHaveCSS("border-top-color", INK_BORDER);
    // The locked row and its neighbour on the same line have the same height.
    const neighbour = await picker.sizeOf(picker.link("MonitorB8"));
    const lockedBox = await picker.sizeOf(locked);
    expect(lockedBox.height).toBe(neighbour.height);
    expect(lockedBox.height).toBeGreaterThanOrEqual(DESKTOP_ROW_PX);
    // Tab reaches the locked row after the link before it; Enter and a click open nothing.
    await picker.link("MonitorB8").focus();
    await page.keyboard.press("Tab");
    await expect(locked).toBeFocused();
    await expect(locked).toHaveCSS("outline-width", "3px");
    await page.keyboard.press("Enter");
    await locked.click({ force: true });
    expect(new URL(page.url()).pathname).toMatch(/^\/d\/[A-Z0-9]{6}$/u);
    // A model that can run the scenario still opens its device.
    await picker.link("MonitorL15").click();
    await expect(page.getByTestId("screen")).toBeVisible({ timeout: JOIN_TIMEOUT_MS });
    expect(new URL(page.url()).pathname).toMatch(/^\/d\/[A-Z0-9]{6}\/monitor-l15$/u);
  });

  test("SX-82 G1-PLT-061 MP-24 MonitorG1 is the fifth row, a monitor / defibrillator, and a scenario that waits for a 12-lead locks it with the 12-lead named, as high as its neighbours", async ({
    page,
    serverControl,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    const picker = await openPickerWith(page, serverControl, "stroke", "en");
    await expect(picker.rows()).toHaveCount(5);
    const locked = picker.lockedRow("MonitorG1");
    await expect(locked).toHaveAttribute("aria-disabled", "true");
    await expect(locked).toContainText("Monitor / defibrillator");
    await expect(locked).toContainText(
      "Not available with the chosen scenario: it needs a 12-lead ECG.",
    );
    await expect(picker.link("MonitorG1")).toHaveCount(0);
    await expect(locked.locator("[data-icon='lock']")).toBeVisible();
    expect((await picker.sizeOf(locked)).height).toBe(
      (await picker.sizeOf(picker.lockedRow("MonitorD3"))).height,
    );
    // The other rows are links, MonitorG1 stays in its place, last.
    await expect(picker.link("MonitorL15")).toBeVisible();
    await expect(picker.rows().last()).toContainText("MonitorG1");
  });

  for (const theme of ["light", "dark"] as const) {
    test(`SX-81 SX-82 MP-24 UI-23 the picker with locked rows has no WCAG violations at 390 x 844 and 1280 x 800 in the ${theme} theme`, async ({
      page,
      serverControl,
    }) => {
      await page.setViewportSize(PHONE);
      const picker = await openPickerWith(page, serverControl, "tachycardia-pulse", "en", theme);
      await expect(picker.lockedRow("MonitorB8")).toBeVisible();
      await expectNoAxeViolations(page);
      await page.setViewportSize(NOTEBOOK);
      await expectNoAxeViolations(page);
    });
  }

  test("SX-81 the picker on a phone has the heading 26 px, the line Training and the code in the mono font, no code box, no lead and no back link, rows 76 px high 12 px apart, the header with the logo and the name as text", async ({
    page,
    serverControl,
  }) => {
    await page.setViewportSize(PHONE);
    const picker = await openPickerWith(page, serverControl, "stroke", "cs");
    await expect(picker.heading()).toHaveText("Vyberte zařízení");
    await expect(picker.heading()).toHaveCSS("font-size", `${String(PHONE_HEADING_PX)}px`);
    await expect(picker.trainingLine()).toHaveText(/^Trénink [A-Z0-9]{6}$/u);
    await expect(picker.trainingLine()).toHaveCSS("font-size", "15px");
    await expect(picker.code()).toHaveCSS("font-family", /mono|Mono|Courier|monospace/u);
    await expect(picker.code()).toHaveCSS("font-size", "17px");
    await expect(picker.code()).toHaveCSS("letter-spacing", "2.04px");
    await expect(page.locator("main p")).toHaveCount(1);
    await expect(picker.trainingLine()).toHaveCount(1);
    await expect(picker.backLink("← Úvod")).toHaveCount(0);
    await expectRowsAtLeast(picker, PHONE_ROW_PX);
    expect(await gapsBetween(picker)).toEqual([12, 12, 12, 12]);
    await expect(picker.link("MonitorL15")).toHaveCSS("border-top-width", "2px");
    // The header keeps the logo tile and the name as text, not a link, 60 px high (LL-41).
    await expect(picker.header().getByRole("link")).toHaveCount(0);
    await expect(picker.header()).toContainText("OpenResus");
    expect((await picker.sizeOf(picker.header())).height).toBe(60);
  });

  test("SX-82 from --split the heading is 32 px and the rows are two columns at least 104 px high with 16 px gaps, under a hairline below the line Training", async ({
    page,
    serverControl,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    const picker = await openPickerWith(page, serverControl, "stroke", "cs");
    await expect(picker.heading()).toHaveCSS("font-size", `${String(DESKTOP_HEADING_PX)}px`);
    await expectRowsAtLeast(picker, DESKTOP_ROW_PX);
    expect(await gridGaps(picker)).toEqual([16, 16]);
    expect((await picker.sizeOf(picker.models())).width).toBe(880);
  });

  test("SX-82 a code of the wrong shape shows the error text and the way back, and no line Training and no heading", async ({
    page,
  }) => {
    const picker = new DevicePickerPage(page);
    await picker.open("nope");
    await expect(page.getByRole("alert")).toHaveText("This is not a valid training code.");
    await expect(picker.trainingLine()).toHaveCount(0);
    await expect(picker.backLink("← Home")).toBeVisible();
    await expect(picker.heading()).toHaveCount(0);
  });

  test("SX-82 MP-25 an unknown code shows the line Training and the code, the error under it and the way back to the landing page", async ({
    page,
  }) => {
    const picker = new DevicePickerPage(page);
    await picker.open("K7M3QX");
    await expect(page.getByRole("alert")).toHaveText("No training with this code exists.");
    await expect(picker.trainingLine()).toHaveText("Training K7M3QX");
    await expect(picker.rows()).toHaveCount(0);
    await picker.backLink("← Home").click();
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(new LandingPage(page).codeField()).toBeVisible();
  });
});

/** The soft surface and the hairline of the band in the light and the dark theme, as the browser reports them (MP-29, MP-36). */
interface BandColors {
  readonly soft: string;
  readonly hairline: string;
}

const LIGHT_BAND: BandColors = { soft: "rgb(238, 241, 244)", hairline: "rgb(209, 213, 219)" };
const DARK_BAND: BandColors = { soft: "rgb(32, 37, 43)", hairline: "rgb(58, 66, 75)" };

/** The sizes of a card in the phone layout and from `--split` (MP-29, MP-30): the band, its padding, the text row and the type. */
interface CardSizes {
  readonly band: number;
  readonly padTop: number;
  readonly padSide: number;
  readonly bodyTop: number;
  readonly bodySide: number;
  readonly bodyBottom: number;
  readonly name: number;
  /** The line height of the name, 1.25 times its size (MP-30). */
  readonly nameLine: number;
  readonly kind: number;
  /** The least height of a whole card (MP-23). */
  readonly least: number;
}

const PHONE_CARD: CardSizes = {
  band: 160,
  padTop: 16,
  padSide: 20,
  bodyTop: 12,
  bodySide: 16,
  bodyBottom: 14,
  name: 18,
  nameLine: 22.5,
  kind: 14,
  least: PHONE_ROW_PX,
};

const DESKTOP_CARD: CardSizes = {
  band: 216,
  padTop: 20,
  padSide: 28,
  bodyTop: 16,
  bodySide: 20,
  bodyBottom: 18,
  name: 22,
  nameLine: 27.5,
  kind: 16,
  least: DESKTOP_ROW_PX,
};

/** How far a measured length may be from its value, in CSS pixels (rounding). */
const ROUNDING_PX = 0.5;

/** How far `sizes` may be from the drawn width, in CSS pixels (MP-31). */
const SIZES_TOLERANCE_PX = 2;

/** Every card of the list, link or locked, in order. */
async function cardsOf(picker: DevicePickerPage): Promise<readonly Locator[]> {
  await expect(picker.rows()).toHaveCount(5);
  return picker.rows().all();
}

/** The text row under the band of a card: the next sibling of the band. */
function bodyOf(picker: DevicePickerPage, card: Locator): Locator {
  return picker.band(card).locator("xpath=following-sibling::*[1]");
}

test.describe("the pictures on the cards of the picker", () => {
  for (const [layout, size, sizes] of [
    ["phone", PHONE, PHONE_CARD],
    ["desktop", NOTEBOOK, DESKTOP_CARD],
  ] as const) {
    test(`MP-28 MP-29 MP-30 MP-33 a card is the band with the picture on its lower edge and the text row under it, the band ${String(sizes.band)} px high for every model, the ${layout} layout`, async ({
      page,
      serverControl,
    }) => {
      await page.setViewportSize(size);
      const picker = await openPickerWith(page, serverControl, "stroke", "cs");
      await picker.loadAllPictures();
      const heights: number[] = [];
      for (const card of await cardsOf(picker)) {
        const band = await picker.boxOf(picker.band(card));
        const cardBox = await picker.boxOf(card);
        const image = await picker.boxOf(picker.picture(card));
        heights.push(cardBox.height);
        expect(band.height).toBe(sizes.band);
        // The card's 2 px frame is outside the band; the picture is inside the padding of the band.
        expect(band.width).toBeCloseTo(cardBox.width - 4, 1);
        expect(band.x - cardBox.x).toBeCloseTo(2, 1);
        expect(image.x - band.x).toBeCloseTo(sizes.padSide, 1);
        expect(image.y - band.y).toBeCloseTo(sizes.padTop, 1);
        // The picture stands on the lower edge of the band, above its 1 px hairline.
        expect(Math.abs(image.y + image.height + 1 - (band.y + band.height))).toBeLessThanOrEqual(
          ROUNDING_PX,
        );
        await expect(picker.picture(card)).toHaveCSS("object-fit", "contain");
        await expect(picker.picture(card)).toHaveCSS("object-position", "50% 100%");
        await expect(picker.band(card)).toHaveCSS("border-bottom-width", "1px");
        const body = bodyOf(picker, card);
        await expect(body).toHaveCSS("padding-top", `${String(sizes.bodyTop)}px`);
        await expect(body).toHaveCSS("padding-left", `${String(sizes.bodySide)}px`);
        await expect(body).toHaveCSS("padding-bottom", `${String(sizes.bodyBottom)}px`);
        await expect(body.locator("span span").first()).toHaveCSS("font-weight", "700");
        await expect(body.locator("span span").first()).toHaveCSS(
          "font-size",
          `${String(sizes.name)}px`,
        );
        await expect(body.locator("span span").first()).toHaveCSS(
          "line-height",
          `${String(sizes.nameLine)}px`,
        );
        await expect(body.locator("span span").nth(1)).toHaveCSS(
          "font-size",
          `${String(sizes.kind)}px`,
        );
      }
      expect(heights.every((height) => height >= sizes.least)).toBe(true);
      if (layout === "desktop") {
        // The cards of one grid row are equally high, a locked card and an open one too.
        expect(heights[0]).toBe(heights[1]);
        expect(heights[2]).toBe(heights[3]);
      }
      // MonitorD3 is locked: its picture is grey and faint, MonitorB8's is as it is.
      const [, , open, locked] = await cardsOf(picker);
      await expect(picker.picture(locked ?? picker.rows())).toHaveCSS("filter", "grayscale(1)");
      await expect(picker.picture(locked ?? picker.rows())).toHaveCSS("opacity", "0.4");
      await expect(picker.picture(open ?? picker.rows())).toHaveCSS("filter", "none");
      await expect(picker.picture(open ?? picker.rows())).toHaveCSS("opacity", "1");
      await expect(locked ?? picker.rows()).toHaveCSS("border-top-color", HAIRLINE_BORDER);
      await expect(locked ?? picker.rows()).toHaveAttribute("aria-disabled", "true");
    });
  }

  test("MP-28 MP-32 a press on the picture of an open card opens the device page, and the picture is not in the accessibility tree", async ({
    page,
    serverControl,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    const picker = await openPickerWith(page, serverControl, "stroke", "en");
    await picker.loadAllPictures();
    await expect(picker.pictures()).toHaveCount(5);
    for (const image of await picker.pictures().all()) {
      await expect(image).toHaveAttribute("alt", "");
    }
    await expect(page.getByRole("img")).toHaveCount(0);
    await expect(picker.link("MonitorL15")).toHaveAccessibleDescription("Monitor / defibrillator");
    await picker.picture(picker.link("MonitorL15")).click();
    await expect(page.getByTestId("screen")).toBeVisible({ timeout: JOIN_TIMEOUT_MS });
    expect(new URL(page.url()).pathname).toMatch(/^\/d\/[A-Z0-9]{6}\/monitor-l15$/u);
  });

  for (const width of [360, 390, 900, 1280, 1920]) {
    test(`MP-31 the picker at ${String(width)} px requests the 640 or 1280 px file of each of the five models once and nothing else, and its sizes give the drawn width`, async ({
      page,
      serverControl,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      const downloads = new PictureDownloads(page);
      const picker = await openPickerWith(page, serverControl, "stroke", "en");
      await picker.loadAllPictures();
      await page.waitForLoadState("networkidle");
      const names = [...(await downloads.names())].sort();
      expect(names.map((name) => name.replace(/-device-(640|1280)$/u, ""))).toEqual([
        "monitor-b8",
        "monitor-c3",
        "monitor-d3",
        "monitor-g1",
        "monitor-l15",
      ]);
      expect(names.every((name) => /-device-(640|1280)$/u.test(name))).toBe(true);
      for (const image of await picker.pictures().all()) {
        const drawn = await picker.drawnPicture(image);
        expect(
          Math.abs(drawn.width - drawn.expected),
          `sizes "${drawn.sizes}" give ${String(drawn.expected)}, drawn ${String(drawn.width)}`,
        ).toBeLessThanOrEqual(SIZES_TOLERANCE_PX);
      }
    });
  }

  for (const [layout, size, sizes] of [
    ["phone", PHONE, PHONE_CARD],
    ["desktop", NOTEBOOK, DESKTOP_CARD],
  ] as const) {
    test(`MP-34 the cards do not shift while the pictures are on their way and arrive, the ${layout} layout`, async ({
      page,
      serverControl,
    }) => {
      await page.setViewportSize(size);
      const held: Route[] = [];
      await page.route(/monitor-[a-z0-9]+-device-\d+-[\w-]+\.webp$/u, (route) => {
        held.push(route);
      });
      const picker = new DevicePickerPage(page);
      await picker.trackLayoutShift();
      await openPickerWith(page, serverControl, "stroke", "cs");
      const cards = await cardsOf(picker);
      for (const card of cards) {
        await card.scrollIntoViewIfNeeded();
      }
      await expect.poll(() => held.length).toBe(5);
      // While the files are on their way the band is the soft surface at its full size, with no picture.
      await cards[0]?.scrollIntoViewIfNeeded();
      await page.evaluate((): void => {
        document.querySelector("main")?.scrollIntoView({ block: "start" });
      });
      const before = await Promise.all(cards.map(async (card) => picker.boxOf(card)));
      for (const card of cards) {
        await expect(picker.band(card)).toHaveCSS("background-color", LIGHT_BAND.soft);
        await expect(picker.picture(card)).toHaveCSS("opacity", "0");
        expect((await picker.boxOf(picker.band(card))).height).toBe(sizes.band);
      }
      await picker.layoutShift(true);
      for (const route of held) {
        await route.continue();
      }
      await picker.loadAllPictures();
      await cards[0]?.scrollIntoViewIfNeeded();
      await page.evaluate((): void => {
        document.querySelector("main")?.scrollIntoView({ block: "start" });
      });
      const after = await Promise.all(cards.map(async (card) => picker.boxOf(card)));
      expect(after).toEqual(before);
      expect(await picker.layoutShift()).toBe(0);
    });
  }

  test("MP-34 a picture that fails to load leaves the empty band at its size: no text, no broken image, nothing moves", async ({
    page,
    serverControl,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    let refused = 0;
    await page.route(/monitor-l15-device-\d+-[\w-]+\.webp$/u, async (route) => {
      refused += 1;
      await route.abort();
    });
    const picker = new DevicePickerPage(page);
    await picker.trackLayoutShift();
    await openPickerWith(page, serverControl, "stroke", "cs");
    const [failed, neighbour] = await cardsOf(picker);
    // The shift of the heading that comes in place of the loading line is not the pictures' (SX-82).
    await picker.layoutShift(true);
    await expect.poll(() => refused).toBeGreaterThan(0);
    await expect(picker.picture(neighbour ?? picker.rows())).toHaveCSS("opacity", "1");
    await expect(picker.picture(failed ?? picker.rows())).toHaveCSS("opacity", "0");
    const band = picker.band(failed ?? picker.rows());
    expect((await picker.boxOf(band)).height).toBe(DESKTOP_CARD.band);
    await expect(band).toHaveCSS("background-color", LIGHT_BAND.soft);
    expect(await band.innerText()).toBe("");
    // The card with the failed picture is as high as its neighbour in the row, and nothing shifted.
    expect((await picker.sizeOf(failed ?? picker.rows())).height).toBe(
      (await picker.sizeOf(neighbour ?? picker.rows())).height,
    );
    expect(await picker.layoutShift()).toBe(0);
  });

  for (const width of [320, 390, 900, 1280]) {
    test(`LS-08 MP-35 the cards at ${String(width)} px stay inside the window and keep the column or the block and its gaps, and the page does not scroll sideways from 320 px`, async ({
      page,
      serverControl,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      const picker = await openPickerWith(page, serverControl, "stroke", "cs");
      await picker.loadAllPictures();
      const boxes = await Promise.all(
        (await cardsOf(picker)).map(async (card) => picker.boxOf(card)),
      );
      expect(boxes.every((box) => box.x >= 0 && box.x + box.width <= width)).toBe(true);
      const list = await picker.models().evaluate((nav) => nav.scrollWidth - nav.clientWidth);
      expect(list).toBeLessThanOrEqual(0);
      // The plain header fits a 320 px window: no element of it ends right of its box. The
      // document does not scroll for such an overflow, so the elements are measured.
      const outside = await picker.header().evaluate((element): number => {
        const right = element.getBoundingClientRect().right;
        return Array.from(element.querySelectorAll("*")).filter((child) => {
          const box = child.getBoundingClientRect();
          return box.width > 0 && box.right > right + 0.5;
        }).length;
      });
      expect(outside).toBe(0);
      expect(await picker.scrollsHorizontally()).toBe(false);
      expect((await picker.widths()).document).toBe(width);
      if (width < 1100) {
        expect(Math.max(...boxes.map((box) => box.width))).toBeLessThanOrEqual(440);
        expect(new Set(boxes.map((box) => box.x)).size).toBe(1);
        expect(await gapsBetween(picker)).toEqual([12, 12, 12, 12]);
      } else {
        expect((await picker.sizeOf(picker.models())).width).toBe(880);
        expect(new Set(boxes.map((box) => box.x)).size).toBe(2);
        expect(await gridGaps(picker)).toEqual([16, 16]);
        // A fifth card stands alone in the left column of the third row.
        expect(boxes[4]?.x).toBe(boxes[0]?.x);
        expect(boxes[4]?.y).toBeGreaterThan(boxes[2]?.y ?? Number.POSITIVE_INFINITY);
      }
    });
  }

  for (const [theme, colors] of [
    ["light", LIGHT_BAND],
    ["dark", DARK_BAND],
  ] as const) {
    test(`MP-36 the band and its line use the tokens of the ${theme} theme, and the picture is the same file`, async ({
      page,
      serverControl,
    }) => {
      await page.setViewportSize(PHONE);
      const picker = await openPickerWith(page, serverControl, "stroke", "cs", theme);
      await picker.loadAllPictures();
      const [first] = await cardsOf(picker);
      await expect(picker.band(first ?? picker.rows())).toHaveCSS("background-color", colors.soft);
      await expect(picker.band(first ?? picker.rows())).toHaveCSS(
        "border-bottom-color",
        colors.hairline,
      );
      await expect(picker.picture(first ?? picker.rows())).toHaveAttribute(
        "src",
        /monitor-l15-device-640/u,
      );
    });
  }

  for (const language of ["cs", "en", "uk"] as const) {
    test(`MP-36 at 320 px in ${language} the texts of a card wrap inside it and do not overlap its icon`, async ({
      page,
      serverControl,
    }) => {
      await page.setViewportSize(SMALL_PHONE);
      const picker = await openPickerWith(page, serverControl, "tachycardia-pulse", language);
      for (const card of await cardsOf(picker)) {
        const frame = await picker.boxOf(card);
        const icon = await picker.boxOf(card.locator("svg"));
        const spans = await bodyOf(picker, card).locator("span span").all();
        for (const span of spans) {
          const text = await picker.boxOf(span);
          expect(text.x).toBeGreaterThanOrEqual(frame.x);
          expect(text.x + text.width).toBeLessThanOrEqual(icon.x + ROUNDING_PX);
          expect(text.y + text.height).toBeLessThanOrEqual(frame.y + frame.height);
        }
      }
      expect(await picker.scrollsHorizontally()).toBe(false);
    });
  }
});
