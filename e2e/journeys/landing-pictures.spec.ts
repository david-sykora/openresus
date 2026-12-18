import { expect, test } from "../fixtures/test.js";
import { LandingPage, PictureDownloads } from "../pages/landing.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { expectNoAxeViolations } from "../support/axe.js";

import type { ThemeName } from "../pages/theme.page.js";
import type { Page } from "@playwright/test";

const LARGE = { width: 1920, height: 1080 } as const;
const PHONE = { width: 390, height: 844 } as const;
const TABLET = { width: 820, height: 1180 } as const;

/** Window widths at which `sizes` is compared with the picture the page draws (LL-29). */
const WIDTHS = [360, 390, 600, 700, 820, 1099, 1100, 1180, 1248, 1360, 1600, 1920, 2560] as const;

/** How far `sizes` may be from the drawn width, in CSS pixels (the 1 px edge of a frame, rounding). */
const SIZES_TOLERANCE_PX = 2;

const THEMES: readonly ThemeName[] = ["light", "dark"];

/** The size of the window in CSS pixels. */
interface WindowSize {
  readonly width: number;
  readonly height: number;
}

/** What the page draws of a picture: the box of the image, and the width the picture itself has inside it. */
interface Drawn {
  readonly sizes: string;
  readonly boxWidth: number;
  readonly pictureWidth: number;
  readonly expected: number;
}

/** A rectangle by its four edges. */
interface EdgeRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** A rectangle by its corner and size. */
interface SizeRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** The model options of step 2 (LL-26). */
type ModelName = "MonitorC3" | "MonitorL15" | "MonitorB8" | "MonitorD3" | "MonitorG1";

/** The axis of the box that limits the art of each model in a window of the LL-25 journey. */
interface ModelLimits {
  readonly MonitorC3: "width" | "height";
  readonly MonitorL15: "width" | "height";
  readonly MonitorB8: "width" | "height";
  readonly MonitorD3: "width" | "height";
  readonly MonitorG1: "width" | "height";
}

/** A window of the LL-25 journey and the axis of the box that limits the art of each model in it. */
interface BoxWindow {
  readonly name: string;
  readonly size: WindowSize;
  readonly limits: ModelLimits;
}

/** The axis that limits the art of a model in a window of the LL-25 journey. */
function limitOf(model: ModelName, boxWindow: BoxWindow): "width" | "height" {
  switch (model) {
    case "MonitorC3":
      return boxWindow.limits.MonitorC3;
    case "MonitorL15":
      return boxWindow.limits.MonitorL15;
    case "MonitorB8":
      return boxWindow.limits.MonitorB8;
    case "MonitorD3":
      return boxWindow.limits.MonitorD3;
    case "MonitorG1":
      return boxWindow.limits.MonitorG1;
    default: {
      const unexpected: never = model;
      return unexpected;
    }
  }
}

/** An option of step 2 and the file of its picture. */
interface DeviceTab {
  readonly model: ModelName;
  readonly file: RegExp;
  /** The file of the same picture at 1280 px, which the dialog opens (LN-24). */
  readonly large: RegExp;
}

/** The options of step 2 in display order (LL-26). */
const DEVICE_OPTIONS: readonly DeviceTab[] = [
  { model: "MonitorC3", file: /monitor-c3-device/u, large: /monitor-c3-device-1280-/u },
  { model: "MonitorL15", file: /monitor-l15-device/u, large: /monitor-l15-device-1280-/u },
  { model: "MonitorB8", file: /monitor-b8-device/u, large: /monitor-b8-device-1280-/u },
  { model: "MonitorD3", file: /monitor-d3-device/u, large: /monitor-d3-device-1280-/u },
  { model: "MonitorG1", file: /monitor-g1-device/u, large: /monitor-g1-device-1280-/u },
];

/** What the browser says of a device picture: the box of the device, the image element, the file and `object-position`. */
interface DeviceMeasure {
  readonly box: EdgeRect;
  readonly image: SizeRect;
  readonly naturalWidth: number;
  readonly naturalHeight: number;
  readonly objectPosition: string;
  readonly objectFit: string;
}

/** The free bands around the art in its box, in pixels. */
interface ArtGaps {
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
}

/**
 * Where `object-fit: contain` and `object-position` draw the art of a device picture, as the free
 * band on each side of the box of the device. `object-position` is read as the browser computes
 * it (`50% 100%` for `bottom`): the percentages of the free space on each axis.
 */
function artGaps(measure: DeviceMeasure): ArtGaps {
  const { box, image } = measure;
  const ratio = measure.naturalWidth / Math.max(1, measure.naturalHeight);
  const artWidth = Math.min(image.width, image.height * ratio);
  const artHeight = Math.min(image.height, image.width / ratio);
  const [positionX, positionY] = measure.objectPosition
    .split(" ")
    .map((value) => Number.parseFloat(value) / 100);
  const artLeft = image.left + (image.width - artWidth) * (positionX ?? 0.5);
  const artTop = image.top + (image.height - artHeight) * (positionY ?? 0.5);
  return {
    left: artLeft - box.left,
    right: box.right - (artLeft + artWidth),
    bottom: box.bottom - (artTop + artHeight),
    top: artTop - box.top,
  };
}

/**
 * The breaks of the rule of LL-25 for the free bands (LL-25, UI-34): where the width limits the art it
 * touches the sides and the bottom (no band there, a band at the top only); where the height limits it
 * it touches the top and the bottom, sits in the middle (the same band left and right) and the bands
 * are at the sides. A band of at most 1 px counts as touching.
 */
function bandViolations(gaps: ArtGaps, limit: "width" | "height"): readonly string[] {
  const touching = (band: number): boolean => Math.abs(band) <= 1;
  const found: string[] = [];
  if (limit === "width") {
    for (const [side, band] of [
      ["left", gaps.left],
      ["right", gaps.right],
      ["bottom", gaps.bottom],
    ] as const) {
      if (!touching(band)) {
        found.push(`a band of ${String(band)} px at the ${side}, the art should touch it`);
      }
    }
  } else {
    for (const [side, band] of [
      ["top", gaps.top],
      ["bottom", gaps.bottom],
    ] as const) {
      if (!touching(band)) {
        found.push(`a band of ${String(band)} px at the ${side}, the art should touch it`);
      }
    }
    if (!touching(gaps.left - gaps.right)) {
      found.push(
        `the art is not in the middle: ${String(gaps.left)} px left, ${String(gaps.right)} px right`,
      );
    }
  }
  return found;
}

/** One entry of a `sizes` list: the media condition, when there is one, and the length. */
interface SizesEntry {
  readonly media: string | undefined;
  readonly length: string;
}

/** Splits a `sizes` value at the commas that are not inside brackets (`min(a, b)` is one length). */
function sizesEntries(sizes: string): readonly SizesEntry[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let at = 0; at < sizes.length; at += 1) {
    const character = sizes.charAt(at);
    depth += character === "(" ? 1 : character === ")" ? -1 : 0;
    if (character === "," && depth === 0) {
      parts.push(sizes.slice(start, at).trim());
      start = at + 1;
    }
  }
  parts.push(sizes.slice(start).trim());
  return parts.map((part): SizesEntry => {
    const media = /^(\([^)]*\))\s+(.*)$/u.exec(part);
    return media === null
      ? { media: undefined, length: part }
      : { media: media[1], length: media[2] ?? "" };
  });
}

/**
 * Reads, for the picture at `index` of the page, the `sizes` it declares, the width it is drawn at,
 * and the width the first entry of `sizes` that matches the window gives. The entries are
 * evaluated by the browser itself: a probe element gets the length as its width.
 */
async function drawnPicture(page: Page, index: number): Promise<Drawn> {
  const image = page.locator("main ol img").nth(index);
  const sizes = (await image.getAttribute("sizes")) ?? "";
  const entries = sizesEntries(sizes);
  const measured = await image.evaluate(
    (element: HTMLImageElement, list: readonly SizesEntry[]) => {
      const entry = list.find(
        (candidate) => candidate.media === undefined || window.matchMedia(candidate.media).matches,
      );
      const probe = document.createElement("div");
      probe.style.cssText = `position:absolute;visibility:hidden;width:${entry?.length ?? "0px"}`;
      document.body.append(probe);
      const expected = probe.getBoundingClientRect().width;
      probe.remove();
      const box = element.getBoundingClientRect();
      const ratio = element.naturalWidth / Math.max(1, element.naturalHeight);
      // `object-fit: contain`: the picture is as wide as the box, or as the height of the box allows.
      return {
        boxWidth: box.width,
        pictureWidth: Math.min(box.width, box.height * ratio),
        expected,
      };
    },
    entries,
  );
  return { sizes, ...measured };
}

/** Waits until the picture at `index` has loaded, whichever file it chose. */
async function loaded(page: Page, index: number): Promise<void> {
  await expect
    .poll(() =>
      page
        .locator("main ol img")
        .nth(index)
        .evaluate((image: HTMLImageElement): boolean => image.complete && image.naturalWidth > 0),
    )
    .toBe(true);
}

test.describe("landing pictures", () => {
  test("LL-29 LN-21 the sizes of every picture match the width it is drawn at, at every breakpoint and for every model of step 2", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      for (const index of [0, 1, 2, 3]) {
        const image = landing.pictures().nth(index);
        await image.scrollIntoViewIfNeeded();
        await loaded(page, index);
        const drawn = await drawnPicture(page, index);
        // The device picture is as wide as its proportions and the height of its box allow.
        const actual = index === 1 ? drawn.pictureWidth : drawn.boxWidth;
        expect(
          Math.abs(actual - drawn.expected),
          `picture ${String(index)} at ${String(width)} px: sizes "${drawn.sizes}" give ${String(drawn.expected)}, drawn ${String(actual)}`,
        ).toBeLessThanOrEqual(SIZES_TOLERANCE_PX);
      }
    }
    for (const model of ["MonitorL15", "MonitorB8", "MonitorD3", "MonitorG1"]) {
      await landing.modelOption(model).click();
      for (const width of [390, 1180, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await landing.pictures().nth(1).scrollIntoViewIfNeeded();
        await loaded(page, 1);
        const drawn = await drawnPicture(page, 1);
        expect(
          Math.abs(drawn.pictureWidth - drawn.expected),
          `${model} at ${String(width)} px`,
        ).toBeLessThanOrEqual(SIZES_TOLERANCE_PX);
      }
    }
  });

  test("LL-29 LN-21 the 1800 px picture is never in a srcset or a src of the page", async ({
    page,
  }) => {
    await page.setViewportSize(LARGE);
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    for (const index of [0, 1, 2, 3]) {
      await landing.pictures().nth(index).scrollIntoViewIfNeeded();
    }
    const sources = await page.evaluate((): string[] =>
      Array.from(document.images).flatMap((image) => [
        image.getAttribute("srcset") ?? "",
        image.getAttribute("src") ?? "",
        image.currentSrc,
      ]),
    );
    expect(sources.filter((source) => source.includes("-1800-"))).toEqual([]);
  });

  for (const theme of THEMES) {
    test(`LL-30 LN-20 the picture follows the ${theme} theme and the language of the app, not the media query`, async ({
      page,
    }) => {
      await page.setViewportSize(LARGE);
      // The browser prefers the opposite scheme; the stored choice of the app decides.
      await page.emulateMedia({ colorScheme: theme === "light" ? "dark" : "light" });
      const landing = new LandingPage(page);
      await landing.useLook(theme, "cs");
      const downloads = new PictureDownloads(page);
      await landing.openWithSteps();
      await landing.scrollToStep(1);
      await loaded(page, 0);
      expect(
        await landing
          .pictures()
          .first()
          .evaluate((image: HTMLImageElement) => image.currentSrc),
      ).toContain(`session-setup-${theme}-cs-640-`);
      const other = theme === "light" ? "dark" : "light";
      expect(
        (await downloads.names()).filter(
          (name) => name.includes(`-${other}-`) || name.includes("-en-"),
        ),
      ).toEqual([]);
    });
  }

  test("LL-30 LN-20 a theme toggle swaps the picture in place: the old picture stays until the new one is ready, and only the pictures on show are asked for again", async ({
    page,
  }) => {
    await page.setViewportSize(LARGE);
    const landing = new LandingPage(page);
    await landing.useLook("light", "en");
    const theme = new ThemePage(page);
    const downloads = new PictureDownloads(page);
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    // The pictures of the dark theme arrive only when the test lets them.
    await page.route(/-dark-en-\d+-[\w-]+\.webp$/u, async (route) => {
      await held;
      await route.continue();
    });
    await landing.openWithSteps();
    await landing.scrollToStep(1);
    await loaded(page, 0);
    const image = landing.pictures().first();
    // The first picture has faded in completely before the theme changes.
    await expect.poll(() => landing.styleOf(image, "opacity")).toBe("1");
    const before = await image.evaluate((element: HTMLImageElement) => element.currentSrc);
    expect(before).toContain("session-setup-light-en-640-");
    const shownBefore = (await downloads.names()).filter(
      (name) => name.startsWith("panel-") || name.startsWith("session-"),
    );

    await theme.toggleToDark().click();
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
    // The new file is on its way and held: the old picture is still drawn, with pixels.
    const during = await image.evaluate((element: HTMLImageElement) => ({
      src: element.currentSrc,
      drawn: element.complete && element.naturalWidth > 0,
      opacity: getComputedStyle(element).opacity,
    }));
    expect(during).toEqual({ src: before, drawn: true, opacity: "1" });

    release();
    await expect
      .poll(() => image.evaluate((element: HTMLImageElement) => element.currentSrc))
      .toContain("session-setup-dark-en-640-");
    await loaded(page, 0);
    // Each picture that was on show asked for its dark file once; none that was not on show did.
    const names = await downloads.names();
    const darkNames = names.filter((name) => name.includes("-dark-"));
    const lightShown = shownBefore.map((name) => name.replace("-light-", "-dark-"));
    expect([...new Set(darkNames)].sort()).toEqual([...new Set(lightShown)].sort());
    expect(darkNames.length).toBe(new Set(darkNames).size);
    expect(names.filter((name) => name.includes("-cs-"))).toEqual([]);
  });

  test("LL-30 LN-20 a language toggle swaps the picture to the Czech one without a reload", async ({
    page,
  }) => {
    await page.setViewportSize(LARGE);
    const landing = new LandingPage(page);
    await landing.useLook("light", "en");
    const downloads = new PictureDownloads(page);
    await landing.openWithSteps();
    await landing.scrollToStep(1);
    await loaded(page, 0);
    await page.evaluate((): void => {
      Reflect.set(window, "keptAcrossToggle", true);
    });
    await page.getByLabel("Language").selectOption("cs");
    const image = landing.pictures().first();
    await expect
      .poll(() => image.evaluate((element: HTMLImageElement) => element.currentSrc))
      .toContain("session-setup-light-cs-640-");
    expect(await page.evaluate((): unknown => Reflect.get(window, "keptAcrossToggle"))).toBe(true);
    await expect(image).toHaveAttribute("alt", /scénářem/u);
    expect((await downloads.names()).filter((name) => name.includes("-dark-"))).toEqual([]);
  });

  test("LL-30 a language toggle swaps the picture to the Ukrainian one without a reload, lazily, and an English visitor loads no Ukrainian file", async ({
    page,
  }) => {
    await page.setViewportSize(LARGE);
    const landing = new LandingPage(page);
    await landing.useLook("light", "en");
    const downloads = new PictureDownloads(page);
    await landing.openWithSteps();
    await landing.scrollToStep(1);
    await loaded(page, 0);
    expect((await downloads.names()).filter((name) => name.includes("-uk-"))).toEqual([]);
    await page.evaluate((): void => {
      Reflect.set(window, "keptAcrossUkrainian", true);
    });
    await page.getByLabel("Language").selectOption("uk");
    const image = landing.pictures().first();
    await expect
      .poll(() => image.evaluate((element: HTMLImageElement) => element.currentSrc))
      .toContain("session-setup-light-uk-640-");
    expect(await page.evaluate((): unknown => Reflect.get(window, "keptAcrossUkrainian"))).toBe(
      true,
    );
    await expect(image).toHaveAttribute("alt", /сценарієм/u);
    // Only the pictures on show were asked for in Ukrainian, none of the dark theme.
    const names = await downloads.names();
    expect(names.filter((name) => name.includes("-dark-"))).toEqual([]);
    expect(names.filter((name) => name.includes("-uk-")).length).toBeLessThanOrEqual(2);
  });

  test("LL-30 LN-23 while a picture loads its box shows the soft surface and then fades the picture in over at most 200 ms", async ({
    page,
  }) => {
    await page.setViewportSize(LARGE);
    const landing = new LandingPage(page);
    await landing.useLook("light", "en");
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/session-setup-light-en-\d+-[\w-]+\.webp$/u, async (route) => {
      await held;
      await route.continue();
    });
    await landing.openWithSteps();
    const image = landing.pictures().first();
    await image.scrollIntoViewIfNeeded();
    const box = image.locator("xpath=..");
    expect(await landing.styleOf(box, "background-color")).toBe(
      await landing.colourOfToken("--color-soft"),
    );
    expect(await landing.styleOf(image, "opacity")).toBe("0");
    const seconds = Number.parseFloat(await landing.styleOf(image, "transition-duration"));
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThanOrEqual(0.2);
    release();
    await expect.poll(() => landing.styleOf(image, "opacity")).toBe("1");
  });

  test("LL-30 LN-23 with reduced motion the picture does not fade", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    expect(await landing.styleOf(landing.pictures().first(), "transition-duration")).toBe("0s");
  });

  test("LL-30 LN-23 a picture that fails to load shows its text alternative in the box", async ({
    page,
  }) => {
    await page.setViewportSize(LARGE);
    await page.route(/session-setup-light-en-\d+-[\w-]+\.webp$/u, (route) => route.abort());
    const landing = new LandingPage(page);
    await landing.useLook("light", "en");
    await landing.openWithSteps();
    const image = landing.pictures().first();
    await image.scrollIntoViewIfNeeded();
    const alt = (await image.getAttribute("alt")) ?? "";
    expect(alt.length).toBeGreaterThan(20);
    const box = image.locator("xpath=..");
    await expect(box.getByText(alt, { exact: true })).toBeVisible();
  });

  test("LL-30 LN-23 a picture of another option that fails to load shows its own text alternative, not the picture of the option before it", async ({
    page,
  }) => {
    await page.setViewportSize(LARGE);
    await page.route(/monitor-l15-device-\d+-[\w-]+\.webp$/u, (route) => route.abort());
    await page.route(/panel-scenario-light-en-\d+-[\w-]+\.webp$/u, (route) => route.abort());
    const landing = new LandingPage(page);
    await landing.useLook("light", "en");
    await landing.openWithSteps();
    await landing.deviceBox().scrollIntoViewIfNeeded();
    await loaded(page, 1);
    await landing.modelOption("MonitorL15").click();
    const alt =
      "The simulated MonitorL15 showing the monitoring screen of a patient after return of circulation";
    await expect(
      landing.deviceBox().locator("span[aria-hidden='true']", { hasText: alt }),
    ).toBeVisible();
    await expect(landing.deviceImage()).toHaveCSS("opacity", "0");
    await landing.modelOption("MonitorC3").click();
    await expect(
      landing.deviceBox().locator("span[aria-hidden='true']", { hasText: alt }),
    ).toBeHidden();
    await expect(landing.deviceImage()).toHaveCSS("opacity", "1");

    await landing.viewSelector().scrollIntoViewIfNeeded();
    await loaded(page, 2);
    await landing.viewOption("Scenario").click();
    await expect(
      landing
        .panelBox()
        .locator("span[aria-hidden='true']", { hasText: /^The control panel, the Tasks panel: / }),
    ).toBeVisible();
    await expect(landing.panelImage()).toHaveCSS("opacity", "0");
  });

  for (const theme of THEMES) {
    test(`LL-24 LL-25 LL-33 the frame follows the ${theme} theme through tokens, and the device box has no surface once its picture is on screen`, async ({
      page,
    }) => {
      await page.setViewportSize(LARGE);
      const landing = new LandingPage(page);
      await landing.useLook(theme, "en");
      await landing.openWithSteps();
      const frame = page.locator("main ol figure").first();
      await frame.scrollIntoViewIfNeeded();
      expect(await landing.styleOf(frame, "background-color")).toBe(
        await landing.colourOfToken("--color-soft"),
      );
      expect(await landing.styleOf(frame, "border-top-color")).toBe(
        await landing.colourOfToken("--color-hairline"),
      );
      await expect(frame.locator("[aria-hidden='true']")).toHaveCount(1);
      const badge = frame.locator("[data-badge='magnifier']");
      expect(await landing.styleOf(badge, "background-color")).toBe(
        await landing.colourOfToken("--color-paper"),
      );
      expect(await landing.styleOf(badge, "color")).toBe(
        await landing.colourOfToken("--color-ink"),
      );
      await landing.deviceBox().scrollIntoViewIfNeeded();
      await expect(landing.deviceImage()).toHaveCSS("opacity", "1");
      expect(
        await landing.styleOf(landing.deviceBox().locator("[data-loaded]"), "background-color"),
      ).toBe("rgba(0, 0, 0, 0)");
    });
  }

  /**
   * The windows of the LL-25 journey and which axis of the fixed box limits the art of each model in
   * each: the width of the column or the height of the box (300 px below the split, 400 px from it). The
   * column is 342 px at 390 px, 440 px at 820 px, 512 px at 1280 px and 568 px at 1920 px; the fronts have
   * the proportions 1.410 (MonitorC3), 1.604 (MonitorL15), 1.068 (MonitorB8), 1.205 (MonitorD3) and 1.778
   * (the screen of MonitorG1, 16 to 9), so the width limits a picture where the column is less than the
   * box height times its proportion: always for MonitorG1.
   */
  const BOX_WINDOWS: readonly BoxWindow[] = [
    {
      name: "1920 x 1080",
      size: LARGE,
      limits: {
        MonitorC3: "height",
        MonitorL15: "width",
        MonitorB8: "height",
        MonitorD3: "height",
        MonitorG1: "width",
      },
    },
    {
      name: "1280 x 800",
      size: { width: 1280, height: 800 },
      limits: {
        MonitorC3: "width",
        MonitorL15: "width",
        MonitorB8: "height",
        MonitorD3: "height",
        MonitorG1: "width",
      },
    },
    {
      name: "390 x 844",
      size: PHONE,
      limits: {
        MonitorC3: "width",
        MonitorL15: "width",
        MonitorB8: "height",
        MonitorD3: "width",
        MonitorG1: "width",
      },
    },
    {
      name: "820 x 1180",
      size: TABLET,
      limits: {
        MonitorC3: "height",
        MonitorL15: "width",
        MonitorB8: "height",
        MonitorD3: "height",
        MonitorG1: "width",
      },
    },
  ];

  for (const boxWindow of BOX_WINDOWS) {
    const { name, size } = boxWindow;
    test(`LL-25 the art of each device picture fills its box on the axis that limits it, at ${name}`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      const landing = new LandingPage(page);
      await landing.openWithSteps();
      await landing.deviceBox().scrollIntoViewIfNeeded();
      for (const { model, file } of DEVICE_OPTIONS) {
        await landing.modelOption(model).click();
        await expect(landing.deviceImage()).toHaveAttribute("src", file);
        await loaded(page, 1);
        // The art is measured as `object-fit: contain` and `object-position` draw it in the `<img>`,
        // against the box of the device, so a padding, a smaller image element or a centred
        // picture shows as a gap. LL-25: the whole picture is visible; where the width of the box limits
        // it, the art touches the sides and the bottom and the only free band is at the top; where the
        // height limits it (a tablet), it touches the top and the bottom, sits in the middle and the
        // free bands are at the sides.
        const measure = await landing
          .deviceImage()
          .evaluate((element: HTMLImageElement): DeviceMeasure => {
            const box = element.closest("#landing-device-box")?.getBoundingClientRect();
            const image = element.getBoundingClientRect();
            return {
              box: {
                left: box?.left ?? 0,
                top: box?.top ?? 0,
                right: box?.right ?? 0,
                bottom: box?.bottom ?? 0,
              },
              image: { left: image.left, top: image.top, width: image.width, height: image.height },
              naturalWidth: element.naturalWidth,
              naturalHeight: element.naturalHeight,
              objectPosition: getComputedStyle(element).objectPosition,
              objectFit: getComputedStyle(element).objectFit,
            };
          });
        const gaps = artGaps(measure);
        const where = `${model} at ${name}`;
        // The whole picture stays visible: `contain`, not `cover`, which would crop the art.
        expect(measure.objectFit, `${where}: object-fit`).toBe("contain");
        expect(bandViolations(gaps, limitOf(model, boxWindow)), where).toEqual([]);
      }
    });
  }

  test("LL-31 LN-24 activating a picture with the keyboard opens the 1800 px file in the dialog, named by the alt text; Esc closes it and the focus returns", async ({
    page,
  }) => {
    await page.setViewportSize(LARGE);
    const landing = new LandingPage(page);
    await landing.useLook("light", "en");
    const downloads = new PictureDownloads(page);
    await landing.openWithSteps();
    await landing.scrollToStep(1);
    await loaded(page, 0);
    expect((await downloads.names()).some((name) => name.endsWith("-1800"))).toBe(false);
    const alt = (await landing.pictures().first().getAttribute("alt")) ?? "";
    const button = landing.enlargeButtons().first();
    await button.focus();
    await page.keyboard.press("Enter");
    const dialog = landing.dialog();
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("dialog", { name: alt })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
    await expect
      .poll(async () => (await downloads.names()).filter((name) => name.endsWith("-1800")))
      .toEqual(["session-setup-light-en-1800"]);
    await expect(dialog.locator("img")).toHaveJSProperty("complete", true);
    await expectFitsWindow(page, LARGE);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
  });

  test("LL-31 LN-24 the device pictures of the five options open the 1280 px file", async ({
    page,
  }) => {
    await page.setViewportSize(LARGE);
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    await landing.deviceBox().scrollIntoViewIfNeeded();
    await loaded(page, 1);
    for (const { model, file, large } of DEVICE_OPTIONS) {
      await landing.modelOption(model).click();
      await expect(landing.deviceImage()).toHaveAttribute("src", file);
      await loaded(page, 1);
      await landing.enlargeButtons().nth(1).click();
      await expect(landing.dialog().locator("img")).toHaveAttribute("src", large);
      await landing.dialog().getByRole("button", { name: "Close" }).click();
      await expect(landing.dialog()).toBeHidden();
    }
  });

  test("LL-31 LN-24 the close control closes the dialog and the picture button has the Czech name in Czech", async ({
    page,
  }) => {
    await page.setViewportSize(LARGE);
    const landing = new LandingPage(page);
    await landing.useLook("dark", "cs");
    await landing.openWithSteps();
    await landing.scrollToStep(4);
    await page.getByRole("button", { name: "Zvětšit obrázek" }).last().click();
    await landing.dialog().getByRole("button", { name: "Zavřít" }).click();
    await expect(landing.dialog()).toBeHidden();
  });

  for (const theme of THEMES) {
    test(`LL-31 LN-24 the dialog fits the window and has no WCAG violations in the ${theme} theme, on a desktop and on a phone`, async ({
      page,
    }) => {
      const landing = new LandingPage(page);
      await landing.useLook(theme, "en");
      await landing.openWithSteps();
      for (const size of [LARGE, PHONE]) {
        await page.setViewportSize(size);
        await landing.scrollToStep(3);
        await loaded(page, 2);
        await landing.enlargeButtons().nth(2).click();
        await expect(landing.dialog()).toBeVisible();
        await expect(landing.dialog().locator("img")).toHaveJSProperty("complete", true);
        await expectFitsWindow(page, size);
        await expectNoAxeViolations(page);
        await page.keyboard.press("Escape");
        await expect(landing.dialog()).toBeHidden();
      }
    });
  }

  /** One option of the selector of step 3 and what the alt text of its picture names (MX-111). */
  interface PanelOption {
    readonly name: string;
    readonly alt: RegExp;
  }

  /** The selector of step 3 in a language. */
  interface PanelTexts {
    readonly locale: "en" | "cs" | "uk";
    readonly label: string;
    readonly options: readonly PanelOption[];
  }

  const PANEL_TEXTS: readonly PanelTexts[] = [
    {
      locale: "en",
      label: "Part of the control panel",
      options: [
        { name: "Patient", alt: /run screen/u },
        { name: "Monitor", alt: /the Monitor panel/u },
        { name: "Scenario", alt: /the Tasks panel/u },
      ],
    },
    {
      locale: "cs",
      label: "Část ovládacího panelu",
      options: [
        { name: "Pacient", alt: /obrazovka běhu/u },
        { name: "Monitor", alt: /panel Monitor/u },
        { name: "Scénář", alt: /panel Úkoly/u },
      ],
    },
    {
      locale: "uk",
      label: "Частина панелі керування",
      options: [
        { name: "Пацієнт", alt: /екран прогону/u },
        { name: "Монітор", alt: /панель «Монітор»/u },
        { name: "Сценарій", alt: /панель «Завдання»/u },
      ],
    },
  ];

  for (const texts of PANEL_TEXTS) {
    test(`MX-111 LL-27 the selector of step 3 reads "${texts.label}" and its pictures are named by the run screen, the Monitor panel and the panel Tasks (${texts.locale})`, async ({
      page,
    }) => {
      await page.setViewportSize(LARGE);
      const landing = new LandingPage(page);
      await landing.useLook("light", texts.locale);
      await landing.openWithSteps();
      await landing.viewSelector().scrollIntoViewIfNeeded();
      await expect(landing.viewSelector()).toHaveAccessibleName(texts.label);
      await expect(landing.viewSelector().getByRole("radio")).toHaveText(
        texts.options.map((option) => option.name),
      );
      for (const option of texts.options) {
        await landing.viewOption(option.name).click();
        await expect(landing.panelImage()).toHaveAttribute("alt", option.alt);
      }
    });
  }

  test.describe("on a touch screen", () => {
    test.use({ hasTouch: true });

    test("LL-31 LN-24 a tap opens the large picture on a phone and the close control is reachable", async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      const landing = new LandingPage(page);
      await landing.openWithSteps();
      await landing.scrollToStep(1);
      await loaded(page, 0);
      await landing.enlargeButtons().first().tap();
      await expect(landing.dialog()).toBeVisible();
      await expectFitsWindow(page, PHONE);
      await landing.dialog().getByRole("button", { name: "Close" }).tap();
      await expect(landing.dialog()).toBeHidden();
    });
  });
});

/** The dialog, its picture and its close control are inside the window, and the window does not scroll for them. */
async function expectFitsWindow(page: Page, size: WindowSize): Promise<void> {
  const dialog = page.getByRole("dialog");
  const picture = dialog.locator("img");
  const close = dialog.getByRole("button", { name: /^(Close|Zavřít|Закрити)$/u });
  for (const [name, locator] of [
    ["dialog", dialog],
    ["picture", picture],
    ["close control", close],
  ] as const) {
    const box = await locator.boundingBox();
    if (box === null) {
      throw new Error(`The ${name} is not visible.`);
    }
    expect(box.x, `${name} left`).toBeGreaterThanOrEqual(0);
    expect(box.y, `${name} top`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${name} right`).toBeLessThanOrEqual(size.width);
    expect(box.y + box.height, `${name} bottom`).toBeLessThanOrEqual(size.height);
  }
  const scrolls = await dialog.evaluate(
    (element: HTMLElement): boolean => element.scrollHeight > element.clientHeight + 1,
  );
  expect(scrolls, "the dialog scrolls").toBe(false);
}
