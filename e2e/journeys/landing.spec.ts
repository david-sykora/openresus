import { expect, test } from "../fixtures/test.js";
import { LandingPage } from "../pages/landing.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { RATE_LIMIT_WINDOW_STEP_MS } from "../support/server-control.js";

import type { ThemeName } from "../pages/theme.page.js";
import type { Locator, Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;
const LARGE = { width: 1920, height: 1080 } as const;
const NOTEBOOK = { width: 1280, height: 800 } as const;
const PHONE_SMALL = { width: 360, height: 740 } as const;
const PHONE = { width: 390, height: 844 } as const;

const THEMES: readonly ThemeName[] = ["light", "dark"];

/** A box has a position. */
interface Box {
  readonly y: number;
  readonly height: number;
}

function fullyInside(box: Box, height: number): boolean {
  return box.y >= 0 && box.y + box.height <= height;
}

/** A device link of 60 characters, as a scanner may type it (LN-28). */
const LONG_LINK = `http://${"h".repeat(60 - "http://".length - "/d/AB3K9Q".length)}/d/AB3K9Q`;

/** A box with its horizontal extent. */
interface Wide extends Box {
  readonly x: number;
  readonly width: number;
}

/** The size and position of an element, or a failure when it is not on the page. */
async function boxOf(locator: Locator): Promise<Box & Wide> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element is not visible.");
  }
  return box;
}

/** The rounded boxes of the options of a radio group, in order. */
async function optionBoxes(group: Locator): Promise<readonly RoundedBox[]> {
  return group.getByRole("radio").evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect();
      return {
        x: Math.round(box.x),
        y: Math.round(box.y),
        width: Math.round(box.width),
        height: Math.round(box.height),
      };
    }),
  );
}

/** A box rounded to whole pixels. */
interface RoundedBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The file of the 640 px picture of a model option, for example `monitor-l15-device-640` for `MonitorL15`. */
function deviceFile(model: string): RegExp {
  const files: ReadonlyMap<string, RegExp> = new Map([
    ["MonitorC3", /monitor-c3-device-640/u],
    ["MonitorL15", /monitor-l15-device-640/u],
    ["MonitorB8", /monitor-b8-device-640/u],
    ["MonitorD3", /monitor-d3-device-640/u],
    ["MonitorG1", /monitor-g1-device-640/u],
  ]);
  return files.get(model) ?? /^$/u;
}

/** Whether the step 3 bullets are two columns with the last item across both (LL-23). */
async function expectTwoColumnBullets(landing: LandingPage): Promise<void> {
  const list = landing.stepBullets(3);
  await list.scrollIntoViewIfNeeded();
  const items = await list.locator(":scope > li").evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width) };
    }),
  );
  const xs = items.map((item) => item.x);
  const ys = items.map((item) => item.y);
  // Two columns: the second item is right of the first and on its row, the third is under the first.
  expect(new Set(xs.slice(0, 3)).size).toBe(2);
  expect(xs.at(2)).toBe(xs.at(0));
  expect(ys.at(1)).toBe(ys.at(0));
  expect(new Set(ys.slice(0, 3)).size).toBe(2);
  // The last item starts in the first column and is across both.
  expect(xs.at(-1)).toBe(xs.at(0));
  expect(items.at(-1)?.width).toBeGreaterThan((items.at(0)?.width ?? 0) * 1.8);
}

/**
 * Whether the boxes are rows of three and two (3 + 2), row by row, all equally wide, within a pixel:
 * the model selector below `--wide`.
 */
function expectThreePlusTwo(boxes: readonly RoundedBox[], where: string): void {
  const xs = boxes.map((box) => box.x);
  const ys = boxes.map((box) => box.y);
  expect(boxes, `${where}: five options`).toHaveLength(5);
  expect(xs, `${where}: columns`).toEqual([xs[0], xs[1], xs[2], xs[0], xs[1]]);
  expect(ys, `${where}: rows`).toEqual([ys[0], ys[0], ys[0], ys[3], ys[3]]);
  expect(new Set(xs).size, `${where}: three columns`).toBe(3);
  expect(ys[3], `${where}: second row below the first`).toBeGreaterThan(ys[0] ?? 0);
  const widths = boxes.map((box) => box.width);
  expect(Math.max(...widths) - Math.min(...widths), `${where}: equal widths`).toBeLessThanOrEqual(
    1,
  );
}

/** Whether the boxes stand in one row and are equally wide, within a pixel (LL-26, LL-27). */
function expectOneRowOfEqualWidth(boxes: readonly RoundedBox[], where: string): void {
  const widths = boxes.map((box) => box.width);
  expect(new Set(boxes.map((box) => box.y)).size, `${where}: one row`).toBe(1);
  expect(Math.max(...widths) - Math.min(...widths), `${where}: equal widths`).toBeLessThanOrEqual(
    1,
  );
}

/** Answers every create request with the rate limit, so the create error shows (LL-10). */
async function mockCreateRateLimit(page: Page): Promise<void> {
  await page.route("**/api/sessions", async (route) => {
    await route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({ error: "rateLimited" }),
    });
  });
}

/** Shows both error lines: the join error for a short code and the create error of the mocked rate limit. */
async function showBothErrors(page: Page, landing: LandingPage): Promise<void> {
  await mockCreateRateLimit(page);
  await landing.codeField().fill("ab");
  await landing.connectButton().click();
  await landing.createButton().click();
  await expect(landing.alerts()).toHaveCount(2);
}

/** The size of the window a phone test opens the page in. */
interface WindowSize {
  readonly width: number;
  readonly height: number;
}

/** The two rows of the bottom bar on a phone (LL-53): the toggle and About, then Instagram, Facebook and the open-source line 16 px apart, each on one line inside the window. */
async function expectPhoneRows(
  landing: LandingPage,
  where: string,
  size: WindowSize,
): Promise<void> {
  const how = await boxOf(landing.stepsToggle());
  const about = await boxOf(landing.aboutButton());
  const instagram = await boxOf(landing.instagramLink());
  const facebook = await boxOf(landing.facebookLink());
  const line = await boxOf(landing.openSourceLine());
  // The disclaimer stays on the first screen, above the bar (LL-53, LL-05).
  const disclaimer = await boxOf(landing.disclaimer());
  expect(fullyInside(disclaimer, size.height), `${where}: disclaimer on the first screen`).toBe(
    true,
  );
  expect(
    disclaimer.y + disclaimer.height,
    `${where}: disclaimer above the bar`,
  ).toBeLessThanOrEqual((await boxOf(landing.stepsToggle())).y + 0.5);
  // The text is the same in cs, en and uk (LL-52).
  await expect(landing.instagramLink(), `${where}: text`).toHaveText("Instagram");
  await expect(landing.facebookLink(), `${where}: text`).toHaveText("Facebook");
  // First row: the toggle at the left, About at the right, on one band.
  expect(how.y, `${where}: row 1`).toBeLessThan(about.y + about.height);
  expect(how.y + how.height, `${where}: row 1`).toBeGreaterThan(about.y);
  expect(how.x + how.width, `${where}: row 1 order`).toBeLessThanOrEqual(about.x + 0.5);
  // Second row: Instagram, Facebook and the line side by side, left to right, 16 px apart, under the first row.
  const firstRowBottom = Math.max(how.y + how.height, about.y + about.height);
  for (const box of [instagram, facebook, line]) {
    expect(box.y, `${where}: row 2 under row 1`).toBeGreaterThanOrEqual(firstRowBottom - 0.5);
    expect(box.height, `${where}: row 2 height`).toBeGreaterThanOrEqual(44);
    expect(
      Math.abs(box.y + box.height / 2 - (instagram.y + instagram.height / 2)),
    ).toBeLessThanOrEqual(2);
    expect(box.x + box.width, `${where}: inside the window`).toBeLessThanOrEqual(size.width);
  }
  expect(
    Math.abs(facebook.x - (instagram.x + instagram.width) - 16),
    `${where}: Instagram to Facebook`,
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(line.x - (facebook.x + facebook.width) - 16),
    `${where}: Facebook to the line`,
  ).toBeLessThanOrEqual(1);
  // Nothing wraps out of its row: each link and "About" stays on one line; the line too (a second row of one text line, 44 px band).
  expect(await landing.textLines(landing.instagramLink()), `${where}: Instagram`).toBe(1);
  expect(await landing.textLines(landing.facebookLink()), `${where}: Facebook`).toBe(1);
  expect(await landing.textLines(landing.aboutButton()), `${where}: About`).toBe(1);
  expect(await landing.textLines(landing.openSourceLine()), `${where}: line`).toBe(1);
  expect(about.x + about.width, `${where}: About inside the window`).toBeLessThanOrEqual(
    size.width,
  );
}

test.describe("landing page", () => {
  test("LL-05 LL-42 the first screen is at least as high as the window and shows the disclaimer inside it at 390x844, 1280x800 and 1180x820, also once the section is mounted under it", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    for (const size of [PHONE, NOTEBOOK, COMPACT]) {
      await page.setViewportSize(size);
      await landing.open();
      await landing.openHowItWorks();
      await page.evaluate((): void => {
        document.querySelector("main")?.parentElement?.scrollTo(0, 0);
      });
      expect(await landing.scrollTop()).toBe(0);
      expect(await landing.scrollsHorizontally()).toBe(false);
      const header = await boxOf(landing.header());
      const first = await boxOf(landing.firstScreen());
      expect(header.height + first.height).toBeGreaterThanOrEqual(size.height);
      expect(first.y).toBe(header.height);
      expect(fullyInside(await boxOf(landing.disclaimer()), size.height)).toBe(true);
      expect(fullyInside(await boxOf(landing.createButton()), size.height)).toBe(true);
      expect(fullyInside(await boxOf(landing.aboutButton()), size.height)).toBe(true);
      expect(fullyInside(await boxOf(landing.stepsToggle()), size.height)).toBe(true);
    }
  });

  test("LL-05 on a low window the page scrolls instead of overlapping, and at 360 px nothing scrolls sideways, also with a 60-character link in the field", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await page.setViewportSize({ width: 360, height: 520 });
    await landing.open();
    expect(await landing.scrollsVertically()).toBe(true);
    const code = await boxOf(landing.codeField());
    const create = await boxOf(landing.createButton());
    const disclaimer = await boxOf(landing.disclaimer());
    const toggle = await boxOf(landing.stepsToggle());
    expect(create.y).toBeGreaterThanOrEqual(code.y + code.height);
    expect(disclaimer.y).toBeGreaterThanOrEqual(create.y + create.height);
    expect(toggle.y).toBeGreaterThanOrEqual(disclaimer.y + disclaimer.height);
    await page.setViewportSize(PHONE_SMALL);
    await landing.open();
    expect(await landing.scrollsHorizontally()).toBe(false);
    await landing.scan(LONG_LINK, false);
    await expect(landing.codeField()).toHaveValue(LONG_LINK.toUpperCase());
    expect(await landing.scrollsHorizontally()).toBe(false);
  });

  test("LL-01 LL-41 the header has the logo tile and the name as text, the language select and the theme icon button, both 44 px high at 360 px and 1280 px, and the page has one h1", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    const theme = new ThemePage(page);
    for (const size of [PHONE_SMALL, NOTEBOOK]) {
      await page.setViewportSize(size);
      await landing.open();
      const header = landing.header();
      await expect(header.getByText("OpenResus")).toBeVisible();
      await expect(header.getByRole("heading")).toHaveCount(0);
      await expect(header.locator("svg[data-icon='logo']")).toHaveCount(1);
      await expect(header.getByRole("button", { name: /About/u })).toHaveCount(0);
      const language = await boxOf(header.getByLabel("Language"));
      const toggle = await boxOf(theme.toggle());
      expect(language.height).toBe(44);
      expect(toggle.height).toBe(44);
      expect(toggle.width).toBe(44);
      expect(language.x).toBeLessThan(toggle.x);
      await expect(header.getByRole("link")).toHaveCount(0);
    }
    await expect(landing.headline()).toHaveCount(1);
    await expect(landing.headline()).toHaveText("Acute care training on any screen");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  });

  for (const language of ["en", "cs", "uk"] as const) {
    test(`LL-41 the landing header shows the logo tile, OpenResus, the language and the theme on one row at 360, 390 and 1280 px in ${language}, 60 px high, nothing wrapping or overlapping`, async ({
      page,
    }) => {
      const landing = new LandingPage(page);
      await landing.useLook("light", language);
      for (const size of [PHONE_SMALL, PHONE, NOTEBOOK]) {
        await page.setViewportSize(size);
        await landing.open();
        const header = landing.header();
        const bar = await boxOf(header);
        expect(bar.height).toBe(60);
        const logoElement = header.locator("svg[data-icon='logo']");
        await expect(logoElement).toHaveAttribute("aria-hidden", "true");
        const logo = await boxOf(logoElement.locator("xpath=.."));
        const name = await boxOf(header.getByText("OpenResus", { exact: true }));
        const select = await boxOf(header.locator("select"));
        const theme = await boxOf(header.getByRole("button"));
        expect(name.height, "the name is one line").toBeLessThan(40);
        expect(
          logo.x + logo.width,
          `${String(size.width)}: the logo ends before the name`,
        ).toBeLessThanOrEqual(name.x);
        expect(name.x + name.width, "the name ends before the language").toBeLessThanOrEqual(
          select.x,
        );
        expect(select.x + select.width, "the language ends before the theme").toBeLessThanOrEqual(
          theme.x,
        );
        // The controls keep the side margin of the page, 16 px at least, and stay at the end of the row.
        expect(theme.x + theme.width).toBeLessThanOrEqual(size.width - 16 + 0.5);
        expect(theme.x + theme.width).toBeGreaterThanOrEqual(size.width - 100);
        for (const box of [logo, name, select, theme]) {
          expect(box.y).toBeGreaterThanOrEqual(bar.y);
          expect(box.y + box.height).toBeLessThanOrEqual(bar.y + bar.height);
        }
        expect(await landing.scrollsHorizontally()).toBe(false);
        await expect(header.getByRole("heading")).toHaveCount(0);
      }
    });
  }

  test("LL-01 the language select offers English, Čeština and Українська and the theme button shows a moon in the light theme and a sun in the dark one", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    const theme = new ThemePage(page);
    await theme.useStored("light");
    await landing.open();
    await expect(landing.header().getByLabel("Language").locator("option")).toHaveText([
      "English",
      "Čeština",
      "Українська",
    ]);
    await expect(theme.toggleToDark().locator("svg[data-icon='moon']")).toBeVisible();
    await theme.toggleToDark().click();
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
    await expect(theme.toggleToLight().locator("svg[data-icon='sun']")).toBeVisible();
  });

  test("LL-09 creates a training and stores nothing about it in localStorage", async ({
    page,
    serverControl,
  }) => {
    await serverControl.advanceClock(RATE_LIMIT_WINDOW_STEP_MS);
    await serverControl.releaseFixedSession();
    const landing = new LandingPage(page);
    await landing.open();
    await landing.createButton().click();
    await expect(page.getByRole("heading", { level: 1, name: "Training setup" })).toBeVisible();
    expect(page.url()).toContain("/setup");
    expect(page.url().includes("#")).toBe(false);
    expect(page.url().includes("?t=")).toBe(false);
    const stored = await page.evaluate((): string[] => Object.keys(localStorage));
    expect(stored.some((key) => key.includes("token") || key.includes("session"))).toBe(false);
  });

  test("LL-07 LL-09 Connect and New training are 56 px high ink buttons of the same weight, and Connect keeps its label on one line at 360 px", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    for (const size of [PHONE_SMALL, NOTEBOOK]) {
      await page.setViewportSize(size);
      await landing.open();
      const connect = landing.connectButton();
      const create = landing.createButton();
      expect((await boxOf(connect)).height).toBe(56);
      expect((await boxOf(create)).height).toBe(56);
      expect((await boxOf(landing.codeField())).height).toBe(56);
      const ink = await landing.colourOfToken("--color-ink");
      for (const button of [connect, create]) {
        expect(await landing.styleOf(button, "background-color")).toBe(ink);
        expect(await landing.styleOf(button, "font-weight")).toBe("600");
      }
      const lines = await connect.evaluate((element): number => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return new Set(Array.from(range.getClientRects(), (rect) => Math.round(rect.top))).size;
      });
      expect(lines).toBe(1);
      const button = await boxOf(connect);
      const field = await boxOf(landing.codeField());
      expect(button.x).toBeGreaterThanOrEqual(field.x + field.width);
      expect(button.y + button.height).toBe(field.y + field.height);
    }
  });

  test("LL-06 the code field has a visible label, the paper look and no maxlength, and Enter in it connects", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const landing = new LandingPage(page);
    const theme = new ThemePage(page);
    await landing.open();
    const field = landing.codeField();
    await expect(page.locator("label[for='landing-code']")).toBeVisible();
    await expect(field).toHaveAttribute("autocapitalize", "characters");
    await expect(field).toHaveAttribute("autocomplete", "off");
    await expect(field).toHaveAttribute("autocorrect", "off");
    await expect(field).toHaveAttribute("spellcheck", "false");
    await expect(field).toHaveAttribute("enterkeyhint", "go");
    await expect(field).toHaveAttribute("inputmode", "text");
    await expect(field).not.toHaveAttribute("maxlength", /.*/u);
    expect(await landing.styleOf(field, "font-family")).toBe(await theme.token("--font-mono"));
    expect(await landing.styleOf(field, "border-top-width")).toBe("2px");
    await field.fill(session.sessionCode.toLowerCase());
    await field.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "Choose a device" })).toBeVisible();
  });

  test("LL-08 a short code and an unknown code show their error directly under the field row, mark the field invalid and keep the code", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    const landing = new LandingPage(page);
    await landing.open();
    for (const [typed, text] of [
      ["ab", "This is not a valid training code."],
      ["zzzzzz", "No training with this code exists."],
    ] as const) {
      await landing.codeField().fill(typed);
      await landing.connectButton().click();
      const alert = landing.alerts();
      await expect(alert).toHaveText(text);
      await expect(landing.codeField()).toHaveAttribute("aria-invalid", "true");
      await expect(landing.codeField()).toHaveAttribute("aria-describedby", /.+/u);
      await expect(landing.codeField()).toHaveValue(typed.toUpperCase());
      expect(await landing.styleOf(landing.codeField(), "border-top-width")).toBe("3px");
      const row = await boxOf(landing.codeField());
      const line = await boxOf(alert);
      expect(line.y).toBeGreaterThanOrEqual(row.y + row.height);
      await expect(alert.locator("svg")).toBeVisible();
      await landing.codeField().fill(`${typed}x`);
      await expect(landing.alerts()).toHaveCount(0);
      await expect(landing.codeField()).toHaveAttribute("aria-invalid", "false");
    }
  });

  test("LL-10 a rate limit on New training shows its error under the button above the disclaimer, and the button is usable again", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await mockCreateRateLimit(page);
    const landing = new LandingPage(page);
    await landing.open();
    await landing.createButton().click();
    await expect(landing.alerts()).toHaveText(
      "Too many trainings were started. Wait a moment and try again.",
    );
    await expect(landing.createButton()).toBeEnabled();
    const button = await boxOf(landing.createButton());
    const line = await boxOf(landing.alerts());
    const disclaimer = await boxOf(landing.disclaimer());
    expect(line.y).toBeGreaterThanOrEqual(button.y + button.height);
    expect(disclaimer.y).toBeGreaterThanOrEqual(line.y + line.height);
    await landing.createButton().click();
    await expect(landing.alerts()).toHaveCount(1);
  });

  test("LL-44 the section mounts under the first screen by itself and moves nothing on the first screen, does not scroll the page and does not take the focus, at a phone and a desktop size", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    for (const size of [PHONE, NOTEBOOK]) {
      await page.setViewportSize(size);
      await landing.open();
      const code = await boxOf(landing.codeField());
      const connect = await boxOf(landing.connectButton());
      const create = await boxOf(landing.createButton());
      const toggle = await boxOf(landing.stepsToggle());
      const disclaimer = await boxOf(landing.disclaimer());
      const headline = await boxOf(landing.headline());
      await landing.codeField().focus();
      await expect(landing.steps()).toHaveCount(4);
      await expect(landing.codeField()).toBeFocused();
      expect(await boxOf(landing.codeField())).toEqual(code);
      expect(await boxOf(landing.connectButton())).toEqual(connect);
      expect(await boxOf(landing.createButton())).toEqual(create);
      expect(await boxOf(landing.stepsToggle())).toEqual(toggle);
      expect(await boxOf(landing.disclaimer())).toEqual(disclaimer);
      expect(await boxOf(landing.headline())).toEqual(headline);
      expect(await landing.scrollTop()).toBe(0);
    }
  });

  test("LL-42 the section is under the first screen with its hairline on top and the wheel, the keyboard and the scroll bar reach it", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await page.setViewportSize(NOTEBOOK);
    await landing.open();
    await expect(landing.steps()).toHaveCount(4);
    const first = await boxOf(landing.firstScreen());
    const region = await boxOf(landing.stepsRegion());
    expect(region.y).toBeGreaterThanOrEqual(first.y + first.height - 1);
    await expect(landing.stepsRegion()).toHaveCSS("border-top-width", "1px");
    await expect(landing.stepsRegion()).toHaveCSS("border-top-style", "solid");
    // The wheel reaches it.
    await page.mouse.move(400, 400);
    await page.mouse.wheel(0, 700);
    await expect.poll(() => landing.scrollTop()).toBeGreaterThan(300);
    await page.mouse.wheel(0, -5_000);
    await expect.poll(() => landing.scrollTop()).toBe(0);
    // The keyboard reaches it: End scrolls to the bottom of the page, and the last step is in view.
    await page.locator("main").click({ position: { x: 4, y: 4 } });
    await page.keyboard.press("End");
    await expect
      .poll(async () => (await landing.stepBullets(4).boundingBox())?.y ?? Number.MAX_VALUE)
      .toBeLessThan(NOTEBOOK.height);
    await page.keyboard.press("Home");
    await expect.poll(() => landing.scrollTop()).toBe(0);
    // The scroll bar (the scroll position set as a drag of it does) reaches it as well.
    await page.evaluate((): void => {
      document.querySelector("main")?.parentElement?.scrollTo({ top: 800 });
    });
    expect(await landing.scrollTop()).toBeGreaterThan(0);
    await expect(landing.stepHeading(1)).toBeInViewport();
  });

  test("LL-42 a first wheel turn mounts the section at once when nothing else has", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await landing.freezeClock();
    // The browser's idle moment is the other trigger of the section and is not on the fake clock: under load it came
    // before the first check and the section was there already (1 of 30 runs). It never comes in this test, so the wheel is the only trigger.
    await page.addInitScript((): void => {
      window.requestIdleCallback = (): number => 0;
    });
    await page.setViewportSize(NOTEBOOK);
    await landing.open();
    await expect(landing.stepsToggle()).toBeVisible();
    await expect(landing.steps()).toHaveCount(0);
    await page.mouse.move(400, 400);
    await page.mouse.wheel(0, 300);
    await expect(landing.steps()).toHaveCount(4);
    await expect.poll(() => landing.scrollTop()).toBeGreaterThan(0);
  });

  test("LL-43 the control keeps its place, text, underlined link look, chevron down and 48 px height, and is no disclosure", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    for (const size of [PHONE, NOTEBOOK]) {
      await page.setViewportSize(size);
      await landing.open();
      const toggle = landing.stepsToggle();
      await expect(toggle).toHaveText("How it works");
      await expect(toggle).not.toHaveAttribute("aria-expanded", /.*/u);
      await expect(toggle).not.toHaveAttribute("aria-controls", /.*/u);
      await expect(toggle).toHaveCSS("text-decoration-line", "underline");
      expect((await boxOf(toggle)).height).toBe(48);
      await expect(toggle.locator("svg[data-icon='chevron-down']")).toBeVisible();
      await expect(toggle.locator("svg")).toHaveCSS("transform", "none");
      await expect(
        toggle.locator("xpath=ancestor::*[self::h1 or self::h2 or self::h3]"),
      ).toHaveCount(0);
    }
  });

  for (const press of ["click", "Enter", "Space"] as const) {
    test(`LL-43 the control scrolls to the section with ${press} and moves the focus to the heading, with the address unchanged`, async ({
      page,
    }) => {
      const landing = new LandingPage(page);
      await page.setViewportSize(NOTEBOOK);
      await landing.open();
      const address = page.url();
      const toggle = landing.stepsToggle();
      if (press === "click") {
        await toggle.click();
      } else {
        await toggle.focus();
        await page.keyboard.press(press === "Enter" ? "Enter" : " ");
      }
      await expect(landing.stepsHeading()).toBeFocused();
      // The scroll is smooth, so it takes a moment; it ends with the hairline of the section at the top of the window.
      await expect
        .poll(async () => Math.abs((await boxOf(landing.stepsRegion())).y))
        .toBeLessThanOrEqual(1);
      expect(await landing.scrollTop()).toBeGreaterThan(300);
      expect(page.url()).toBe(address);
      await expect(landing.stepHeading(1)).toBeInViewport();
    });
  }

  test("LL-43 with reduced motion the control jumps to the section at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const landing = new LandingPage(page);
    await page.setViewportSize(NOTEBOOK);
    await landing.open();
    await landing.stepsToggle().click();
    await expect(landing.stepsHeading()).toBeFocused();
    const top = await landing.scrollTop();
    expect(top).toBeGreaterThan(300);
    expect(Math.abs((await boxOf(landing.stepsRegion())).y)).toBeLessThanOrEqual(1);
  });

  test("LL-12 at a desktop size an error line does not move the top of the code row or of the create button", async ({
    page,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    const landing = new LandingPage(page);
    await landing.open();
    const connect = await boxOf(landing.connectButton());
    const create = await boxOf(landing.createButton());
    await showBothErrors(page, landing);
    expect((await boxOf(landing.connectButton())).y).toBe(connect.y);
    expect((await boxOf(landing.createButton())).y).toBeGreaterThanOrEqual(create.y);
    expect(await landing.scrollTop()).toBe(0);
  });

  test("LL-08 LL-10 both errors at once show each line under its own action at 390x844 with nothing overlapping", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    const landing = new LandingPage(page);
    await landing.open();
    await showBothErrors(page, landing);
    const [joinLine, createLine] = [landing.alerts().nth(0), landing.alerts().nth(1)];
    const row = await boxOf(landing.codeField());
    const join = await boxOf(joinLine);
    const create = await boxOf(landing.createButton());
    const second = await boxOf(createLine);
    const disclaimer = await boxOf(landing.disclaimer());
    const toggle = await boxOf(landing.stepsToggle());
    expect(join.y).toBeGreaterThanOrEqual(row.y + row.height);
    expect(create.y).toBeGreaterThanOrEqual(join.y + join.height);
    expect(second.y).toBeGreaterThanOrEqual(create.y + create.height);
    expect(disclaimer.y).toBeGreaterThanOrEqual(second.y + second.height);
    expect(toggle.y).toBeGreaterThanOrEqual(disclaimer.y + disclaimer.height);
    expect(fullyInside(toggle, PHONE.height)).toBe(true);
  });

  test("LL-13 About is a bottom sheet on a phone and a centred dialog on a desktop, with the five lines and the links to the repository and the third-party licences, closing with Close, Escape and a click outside, and the focus returns", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await page.setViewportSize(PHONE);
    await landing.open();
    await landing.aboutButton().click();
    const dialog = page.getByRole("dialog", { name: "About" });
    await expect(dialog).toBeVisible();
    const sheet = await boxOf(dialog);
    expect(sheet.x).toBeCloseTo(0, 0);
    expect(sheet.width).toBeCloseTo(PHONE.width, 0);
    expect(Math.abs(sheet.y + sheet.height - PHONE.height)).toBeLessThanOrEqual(1);
    const lines = dialog.locator("p");
    await expect(lines).toHaveCount(5);
    await expect(lines.nth(0)).toHaveText("OpenResus");
    await expect(lines.nth(1)).toHaveText(/^Version \d+\.\d+\.\d+/u);
    await expect(lines.nth(2)).toHaveText("OpenResus is open source under GPL-3.0-only.");
    await expect(lines.nth(3)).toHaveText("Copyright (C) 2026 David Sykora");
    await expect(lines.nth(4)).toContainText("It is not a medical device");
    await expect(dialog.getByRole("link")).toHaveCount(2);
    await expect(dialog.getByRole("link", { name: "OpenResus on GitHub" })).toHaveAttribute(
      "href",
      "https://github.com/david-sykora/openresus",
    );
    await expect(dialog.getByRole("link", { name: "Third-party licences" })).toHaveAttribute(
      "href",
      /\/THIRD-PARTY-NOTICES\.txt$/u,
    );
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
    await expect(landing.aboutButton()).toBeFocused();
    await landing.aboutButton().click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(landing.aboutButton()).toBeFocused();
    await landing.aboutButton().click();
    await page.mouse.click(PHONE.width / 2, 20);
    await expect(dialog).toBeHidden();

    await page.setViewportSize(NOTEBOOK);
    await landing.aboutButton().click();
    const centred = await boxOf(dialog);
    expect(Math.abs(centred.x + centred.width / 2 - NOTEBOOK.width / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(centred.y + centred.height / 2 - NOTEBOOK.height / 2)).toBeLessThanOrEqual(2);
    expect(centred.width).toBeLessThanOrEqual(480);
    await page.mouse.click(20, 20);
    await expect(dialog).toBeHidden();
    await expect(landing.aboutButton()).toBeFocused();
  });

  test("LL-14 LL-54 Open source · GPL-3.0 leads to the repository and is one of the three links of the first screen", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    const landing = new LandingPage(page);
    await landing.open();
    await expect(landing.openSourceLine()).toBeVisible();
    await expect(landing.openSourceLine()).toHaveAttribute(
      "href",
      "https://github.com/david-sykora/openresus",
    );
    await expect(landing.links()).toHaveCount(3);
    const box = await boxOf(landing.openSourceLine());
    expect(box.height).toBeGreaterThanOrEqual(44);
  });

  test("LL-52 LL-53 from the split the bar reads the toggle, the line, Instagram, Facebook and About from left to right, 24 px apart, 72 px high, with the two addresses in new tabs", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await page.setViewportSize(NOTEBOOK);
    await landing.open();
    const how = await boxOf(landing.stepsToggle());
    const line = await boxOf(landing.openSourceLine());
    const instagram = await boxOf(landing.instagramLink());
    const facebook = await boxOf(landing.facebookLink());
    const about = await boxOf(landing.aboutButton());
    expect(how.x + how.width).toBeLessThan(line.x);
    expect(Math.abs(instagram.x - (line.x + line.width) - 24)).toBeLessThanOrEqual(1);
    expect(Math.abs(facebook.x - (instagram.x + instagram.width) - 24)).toBeLessThanOrEqual(1);
    expect(Math.abs(about.x - (facebook.x + facebook.width) - 24)).toBeLessThanOrEqual(1);
    const bar = await boxOf(landing.bottomRow());
    expect(bar.height).toBe(72);
    for (const box of [how, line, instagram, facebook, about]) {
      expect(Math.abs(box.y + box.height / 2 - (bar.y + bar.height / 2))).toBeLessThanOrEqual(2);
    }
    await expect(landing.instagramLink()).toHaveAttribute(
      "href",
      "https://www.instagram.com/openresus.training/",
    );
    await expect(landing.facebookLink()).toHaveAttribute(
      "href",
      "https://www.facebook.com/profile.php?id=61586988248593",
    );
    for (const link of [landing.instagramLink(), landing.facebookLink()]) {
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  for (const locale of ["cs", "en", "uk"] as const) {
    test(`LS-08 LL-53 LL-05 on a phone the first row is the toggle and About, the second row Instagram, Facebook and the open-source line 16 px apart, and nothing wraps out of its row or scrolls sideways at 320, 360 and 390 px in ${locale}`, async ({
      page,
    }) => {
      const landing = new LandingPage(page);
      await landing.useLook("light", locale);
      for (const size of [{ width: 390, height: 844 }, PHONE_SMALL, { width: 320, height: 640 }]) {
        await page.setViewportSize(size);
        await landing.open();
        const where = `${locale} at ${String(size.width)} px`;
        await expectPhoneRows(landing, where, size);
        expect(await landing.scrollsHorizontally(), `${where}: no sideways scroll`).toBe(false);
      }
    });
  }

  for (const locale of ["cs", "en", "uk"] as const) {
    for (const theme of THEMES) {
      test(`LS-08 the plain header fits a 320 px window with the name, the language select and the theme button as 44 px targets, and keeps the logo tile from a 358 px window, in ${locale} in the ${theme} theme`, async ({
        page,
      }) => {
        const landing = new LandingPage(page);
        await landing.useLook(theme, locale);
        const header = landing.header();
        const tile = header.locator("svg[data-icon='logo']");
        for (const width of [320, 357, 358, 360, 390]) {
          await page.setViewportSize({ width, height: 640 });
          await landing.open();
          const where = `${locale} ${theme} at ${String(width)} px`;
          const inner = await boxOf(header);
          // Every element of the header ends inside its box, so nothing sticks out of the window.
          const outside = await header.evaluate((element): number => {
            const right = element.getBoundingClientRect().right;
            return Array.from(element.querySelectorAll("*")).filter((child) => {
              const box = child.getBoundingClientRect();
              return box.width > 0 && box.right > right + 0.5;
            }).length;
          });
          expect(outside, `${where}: elements outside the header`).toBe(0);
          expect(inner.x + inner.width, `${where}: header inside the window`).toBeLessThanOrEqual(
            width,
          );
          expect(await landing.scrollsHorizontally(), `${where}: no sideways scroll`).toBe(false);
          // The name and the two controls stay visible; the controls are 44 px targets.
          await expect(header.getByText("OpenResus")).toBeVisible();
          const select = await boxOf(header.getByRole("combobox"));
          const toggle = await boxOf(header.getByRole("button"));
          expect(select.height, `${where}: language select`).toBeGreaterThanOrEqual(44);
          expect(select.width, `${where}: language select`).toBeGreaterThanOrEqual(44);
          expect([toggle.width, toggle.height], `${where}: theme button`).toEqual([44, 44]);
          expect(select.x + select.width, `${where}: order`).toBeLessThanOrEqual(toggle.x + 0.5);
          // The tile is left out only while the header's box is narrower than its 326 px of content
          // (a window below 358 px); from there on it is the 32 px tile.
          if (width < 358) {
            await expect(tile, `${where}: tile left out`).toBeHidden();
          } else {
            const box = await boxOf(tile.locator(".."));
            expect([box.width, box.height], `${where}: tile`).toEqual([32, 32]);
          }
        }
      });
    }
  }

  for (const theme of THEMES) {
    test(`LL-52 each social link is a text link in the look of About, at least 44 px high, with no glyph, and focus shows the ring of the open-source line, in the ${theme} theme`, async ({
      page,
    }) => {
      const landing = new LandingPage(page);
      await landing.useLook(theme, "en");
      await page.setViewportSize(NOTEBOOK);
      await landing.open();
      const ink = await landing.colourOfToken("--color-ink");
      for (const link of [landing.instagramLink(), landing.facebookLink()]) {
        const box = await boxOf(link);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(await landing.styleOf(link, "color")).toBe(ink);
        expect(await landing.styleOf(link, "background-color")).toBe("rgba(0, 0, 0, 0)");
        expect(await landing.styleOf(link, "border-top-width")).toBe("0px");
        expect(await landing.styleOf(link, "text-decoration-line")).toBe("underline");
        for (const property of ["font-size", "font-weight", "text-underline-offset"]) {
          expect(await landing.styleOf(link, property), property).toBe(
            await landing.styleOf(landing.aboutButton(), property),
          );
        }
        await expect(link.locator("svg, img")).toHaveCount(0);
      }
      await expect(landing.instagramLink()).toHaveText("Instagram");
      await expect(landing.facebookLink()).toHaveText("Facebook");
      await landing.instagramLink().focus();
      await page.keyboard.press("Tab");
      await expect(landing.facebookLink()).toBeFocused();
      const ring = await landing.styleOf(landing.facebookLink(), "outline-width");
      expect(Number.parseFloat(ring)).toBeGreaterThanOrEqual(3);
      expect(await landing.styleOf(landing.facebookLink(), "outline-color")).toBe(ink);
      expect(await landing.styleOf(landing.facebookLink(), "outline-style")).toBe("solid");
      // `--focus-ring-offset`, the offset of the ring of the open-source line.
      expect(await landing.styleOf(landing.facebookLink(), "outline-offset")).toBe("2px");
    });
  }

  test("LL-54 the Tab order of the bottom row is How it works, About, the open-source line, Instagram and Facebook, and the first screen has three links", async ({
    page,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    const landing = new LandingPage(page);
    await landing.open();
    await landing.stepsToggle().focus();
    const reached: string[] = [];
    for (let press = 0; press < 4; press += 1) {
      await page.keyboard.press("Tab");
      reached.push(
        await page.locator(":focus").evaluate((element): string => element.textContent.trim()),
      );
    }
    expect(reached).toEqual(["About", "Open source · GPL-3.0", "Instagram", "Facebook"]);
    await expect(landing.links()).toHaveCount(3);
  });

  test("LL-04 from the split breakpoint the headline is left of the action block, the bottom bar is 72 px high, and below it the headline is above the actions", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await page.setViewportSize(NOTEBOOK);
    await landing.open();
    const headline = await boxOf(landing.headline());
    const action = await boxOf(landing.codeField());
    expect(headline.x + headline.width).toBeLessThanOrEqual(action.x);
    expect(await landing.styleOf(landing.headline(), "font-size")).toBe("56px");
    const connect = await boxOf(landing.connectButton());
    expect(connect.x + connect.width).toBeLessThanOrEqual(NOTEBOOK.width - 96);
    const bar = await boxOf(landing.stepsToggle().locator("xpath=../.."));
    expect(bar.height).toBe(72);
    expect(bar.y + bar.height).toBe(NOTEBOOK.height);
    for (const size of [COMPACT, LARGE]) {
      await page.setViewportSize(size);
      expect(await landing.scrollsHorizontally()).toBe(false);
    }
    await page.setViewportSize({ width: 1099, height: 820 });
    const stacked = await boxOf(landing.headline());
    const below = await boxOf(landing.codeField());
    expect(below.y).toBeGreaterThanOrEqual(stacked.y + stacked.height);
  });

  test("LL-03 on a phone the column is centred and at most 440 px wide, the headline is 32 px, and at 360 px the side margin is 16 px", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await page.setViewportSize(PHONE_SMALL);
    await landing.open();
    expect(await landing.styleOf(landing.headline(), "font-size")).toBe("32px");
    expect((await boxOf(landing.headline())).x).toBe(16);
    await page.setViewportSize(PHONE);
    expect((await boxOf(landing.headline())).x).toBe(24);
    await page.setViewportSize({ width: 800, height: 900 });
    const create = await boxOf(landing.createButton());
    expect(create.width).toBeLessThanOrEqual(440);
    expect(Math.abs(create.x + create.width / 2 - 400)).toBeLessThanOrEqual(1);
    const header = await boxOf(landing.header());
    expect(header.width).toBeGreaterThan(700);
  });

  test("LL-20 LL-23 LL-43 the section has its heading for assistive technology, the intro, an ordered list of four steps with their headings and sentences, and the closing block, in this order", async ({
    page,
  }) => {
    await page.setViewportSize(COMPACT);
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    const region = landing.stepsRegion();
    const blocks = await region.evaluate((element): string[] => {
      const content = element.querySelector("section > div > div");
      return [...(content?.children ?? [])].map((child) => child.tagName);
    });
    expect(blocks).toEqual(["H2", "P", "OL", "DIV"]);
    await expect(landing.stepsHeading()).toHaveCount(1);
    await expect(landing.stepsHeading()).toHaveAttribute("tabindex", "-1");
    expect((await landing.stepsHeading().boundingBox())?.width).toBe(1);
    await expect(region.locator("ol")).toHaveCount(1);
    await expect(region.locator("p").first()).toHaveText(
      "Run a training on this device and connect a tablet, phone or second screen as the monitor. Simulators of patient monitors and defibrillators, free and open source.",
    );
    await expect(landing.stepHeadings()).toHaveText([
      "Create a training",
      "Connect the monitor",
      "Run the scenario",
      "Debrief",
    ]);
    await expect(landing.stepLead(1)).toHaveText("Create a training, then choose a scenario.");
    await expect(landing.stepLead(2)).toHaveText(
      "Open the monitor on a tablet, phone or any second screen: with the code, the QR code or the link, and choose the monitor model.",
    );
    await expect(landing.stepLead(3)).toHaveText(
      "On this device control the patient in the control panel and record events.",
    );
    await expect(landing.stepLead(4)).toHaveText("After the run review the course in Debriefing.");
    const closing = region.locator("ol + div > p");
    await expect(closing).toHaveText([
      "OpenResus is open source under GPL-3.0-only.",
      "OpenResus is a tool for training in acute care. It is not a medical device and must never be used for patient care.",
    ]);
    // The hairline on top of the region, in the hairline token (LL-20).
    const line = await landing.styleOf(region, "border-top-color");
    expect(line).toBe(await landing.colourOfToken("--color-hairline"));
  });

  test("LL-21 a step has a 32 px number circle outlined in the text colour (hidden from readers), a bold 21 px h3, and no card, rail or dot, at 390 px", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    const ink = await landing.colourOfToken("--color-ink");
    for (const step of [1, 2, 3, 4]) {
      const circle = landing.stepNumber(step);
      await expect(circle).toHaveText(String(step));
      await expect(circle).toHaveAttribute("aria-hidden", "true");
      expect(await landing.sizeOf(circle)).toBe("32x32");
      expect(await landing.styleOf(circle, "border-top-width")).toBe("2px");
      expect(await landing.styleOf(circle, "border-top-color")).toBe(ink);
      expect(await landing.styleOf(circle, "border-top-left-radius")).not.toBe("0px");
      expect(await landing.styleOf(circle, "font-weight")).toBe("700");
      const heading = landing.stepHeading(step);
      expect(await landing.styleOf(heading, "font-size")).toBe("21px");
      expect(await landing.styleOf(heading, "font-weight")).toBe("700");
      const item = landing.steps().nth(step - 1);
      expect(await landing.styleOf(item, "box-shadow")).toBe("none");
      expect(await landing.styleOf(item, "background-color")).toBe("rgba(0, 0, 0, 0)");
      expect(await landing.styleOf(item, "border-top-width")).toBe("0px");
    }
    await expect(page.locator("ol ul svg")).toHaveCount(0);
  });

  test("LL-21 on a phone every step is one column: heading, sentence, picture, selector and bullets, one under the other, all as wide as the centred column", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    for (const step of [1, 2, 3, 4]) {
      const parts = [
        landing.stepHeading(step),
        landing.stepLead(step),
        landing.stepPicture(step),
        ...(step === 2 ? [landing.modelSelector()] : []),
        ...(step === 3 ? [landing.viewSelector()] : []),
        landing.stepBullets(step),
      ];
      const boxes = [];
      for (const part of parts) {
        boxes.push(await landing.pageBox(part));
      }
      // One under the other, in this order.
      const tops = boxes.map((box) => box.y);
      expect(tops, `step ${String(step)}`).toEqual([...tops].sort((a, b) => a - b));
      for (const [index, box] of boxes.entries()) {
        const next = boxes.at(index + 1);
        expect(
          box.y + box.height,
          `step ${String(step)} part ${String(index)}`,
        ).toBeLessThanOrEqual((next?.y ?? Number.POSITIVE_INFINITY) + 1);
      }
      // The picture block is the whole column: 342 px at 390 px (24 px margins).
      const media = await landing.pageBox(landing.stepMedia(step));
      expect(Math.abs(media.width - 342)).toBeLessThanOrEqual(1);
      expect(Math.abs(media.x - 24)).toBeLessThanOrEqual(1);
    }
  });

  test("LL-22 from the split every step is two equal columns with a 64 px gap aligned to the top: the text on the left, the picture and the selector on the right, at 1180, 1280 and 1920", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    for (const size of [COMPACT, NOTEBOOK, LARGE]) {
      await page.setViewportSize(size);
      await landing.openWithSteps();
      for (const step of [1, 2, 3, 4]) {
        const whole = await landing.pageBox(landing.steps().nth(step - 1));
        const heading = await landing.pageBox(landing.stepHeading(step));
        const lead = await landing.pageBox(landing.stepLead(step));
        const bullets = await landing.pageBox(landing.stepBullets(step));
        const media = await landing.pageBox(landing.stepMedia(step));
        const where = `step ${String(step)} at ${String(size.width)} px`;
        const column = (whole.width - 64) / 2;
        expect(Math.abs(media.width - column), `${where}: picture column`).toBeLessThanOrEqual(1);
        expect(Math.abs(media.x - (whole.x + column + 64)), `${where}: gap`).toBeLessThanOrEqual(1);
        // The picture block starts where the step starts (aligned to the top).
        expect(Math.abs(media.y - whole.y), `${where}: top`).toBeLessThanOrEqual(1);
        // The text stays on the left, the bullets under the sentence.
        expect(heading.x + heading.width, where).toBeLessThanOrEqual(whole.x + column + 1);
        expect(lead.y, where).toBeGreaterThanOrEqual(heading.y + heading.height - 1);
        expect(bullets.y, where).toBeGreaterThanOrEqual(lead.y + lead.height - 1);
        expect(bullets.x + bullets.width, where).toBeLessThanOrEqual(whole.x + column + 1);
        expect(
          bullets.y - (lead.y + lead.height),
          `${where}: bullets under the sentence`,
        ).toBeLessThan(40);
      }
      // The frame is 96 px from the window at 1180 and 1280, and at most 1392 px wide.
      const first = await landing.pageBox(landing.steps().first());
      const margin = size.width <= 1392 ? 96 : (size.width - 1392) / 2 + 96;
      expect(Math.abs(first.x - margin)).toBeLessThanOrEqual(1);
    }
  });

  test("LL-21 LL-22 the number circle is 36 px and the heading 26 px bold from the split", async ({
    page,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    for (const step of [1, 2, 3, 4]) {
      expect(await landing.sizeOf(landing.stepNumber(step))).toBe("36x36");
      expect(await landing.styleOf(landing.stepHeading(step), "font-size")).toBe("26px");
      expect(await landing.styleOf(landing.stepHeading(step), "font-weight")).toBe("700");
    }
  });

  test("LL-23 the four bullet lists have the items in the specified order, as plain bullets, step 3 in two columns with the last across both", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    await expect(landing.features(1)).toHaveText([
      "Choose from several high-fidelity monitor simulators",
      "Pick a setup profile and a ready-made scenario",
      "Scenarios in English, Czech and Ukrainian",
    ]);
    await expect(landing.features(2)).toHaveText([
      "Responsive, ideal for tablets and phones",
      "Optimised for touch displays",
      "Configurable layout",
      "Control from several devices at once",
    ]);
    await expect(landing.features(3)).toHaveText([
      "ECG",
      "NIBP",
      "Pacing",
      "Cardioversion",
      "Manual & AED mode",
      "CO₂",
      "Temperature",
      "Alarms",
      "Many rhythms, pathologies and artefacts",
    ]);
    await expect(landing.features(4)).toHaveText([
      "Prepare your scenario in advance",
      "Review the event timeline with automatic events",
      "Key times: to CPR, first shock, adrenaline, ROSC",
      "Task results by scenario phase, with deadlines",
    ]);
    expect(await landing.styleOf(landing.features(1).first(), "display")).toBe("list-item");
    await expectTwoColumnBullets(landing);
  });

  test("LL-24 LL-25 every picture has an alt, a size, srcset of 640 and 1280 only, async decoding and lazy loading, with no eager exception", async ({
    page,
  }) => {
    await page.setViewportSize(COMPACT);
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    const images = landing.pictures();
    await expect(images).toHaveCount(4);
    for (const index of [0, 1, 2, 3]) {
      const image = images.nth(index);
      await image.scrollIntoViewIfNeeded();
      await expect(image).toHaveAttribute("alt", /.{20,}/u);
      await expect(image).toHaveAttribute("loading", "lazy");
      await expect(image).toHaveAttribute("decoding", "async");
      await expect(image).toHaveAttribute("width", /^\d+$/u);
      await expect(image).toHaveAttribute("height", /^\d+$/u);
      await expect(image).toHaveAttribute(
        "srcset",
        /-640-[\w-]+\.webp 640w, \S+-1280-[\w-]+\.webp 1280w$/u,
      );
      expect(await image.getAttribute("srcset")).not.toContain("1800");
    }
    await expect(images.first()).toHaveAttribute("width", "1280");
    await expect(images.first()).toHaveAttribute("height", "800");
  });

  test("LL-24 a view picture frame is a 16:10 box with a hairline edge, 8 px corners and the soft surface, with a 44 px magnifier badge at the lower right and no window bar", async ({
    page,
  }) => {
    for (const size of [PHONE, NOTEBOOK]) {
      await page.setViewportSize(size);
      const landing = new LandingPage(page);
      await landing.openWithSteps();
      for (const step of [1, 3, 4]) {
        const frame = landing
          .steps()
          .nth(step - 1)
          .locator("figure");
        await frame.scrollIntoViewIfNeeded();
        const box = await boxOf(frame);
        expect(Math.abs(box.width / box.height - 1.6)).toBeLessThan(0.02);
        expect(await landing.styleOf(frame, "border-top-width")).toBe("1px");
        expect(await landing.styleOf(frame, "border-top-color")).toBe(
          await landing.colourOfToken("--color-hairline"),
        );
        expect(await landing.styleOf(frame, "border-top-left-radius")).toBe("8px");
        expect(await landing.styleOf(frame, "background-color")).toBe(
          await landing.colourOfToken("--color-soft"),
        );
        const badge = frame.locator("[data-badge='magnifier']");
        expect(await landing.sizeOf(badge)).toBe("44x44");
        const badgeBox = await boxOf(badge);
        expect(badgeBox.x + badgeBox.width).toBeGreaterThan(box.x + box.width - 20);
        expect(badgeBox.y + badgeBox.height).toBeGreaterThan(box.y + box.height - 20);
        // The whole frame is the button: no bar, no lamps, the picture fills the box.
        await expect(frame.locator(":scope > button")).toHaveCount(1);
        await expect(frame.locator("[aria-hidden='true']")).toHaveCount(1);
        const image = await boxOf(frame.locator("img"));
        expect(Math.abs(image.width - (box.width - 2))).toBeLessThanOrEqual(1);
      }
    }
  });

  test("LL-25 LL-26 step 2 shows MonitorC3 first, and the device box has the same fixed size for every model, MonitorG1 included: 300 px high on a phone and at 820 px, 400 px from the split", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    for (const [size, height] of [
      [PHONE, 300],
      [{ width: 820, height: 1180 }, 300],
      [COMPACT, 400],
      [NOTEBOOK, 400],
    ] as const) {
      await page.setViewportSize(size);
      await landing.openWithSteps();
      await landing.deviceBox().scrollIntoViewIfNeeded();
      await expect(landing.modelSelector().getByRole("radio")).toHaveText([
        "MonitorC3",
        "MonitorL15",
        "MonitorB8",
        "MonitorD3",
        "MonitorG1",
      ]);
      await expect(landing.modelOption("MonitorC3")).toHaveAttribute("aria-checked", "true");
      await expect(landing.deviceImage()).toHaveAttribute("src", /monitor-c3-device-640/u);
      const before = await landing.sizeOf(landing.deviceBox());
      expect(before.endsWith(`x${String(height)}`), `${String(size.width)} px: ${before}`).toBe(
        true,
      );
      for (const model of ["MonitorL15", "MonitorB8", "MonitorD3", "MonitorG1", "MonitorC3"]) {
        await landing.modelOption(model).click();
        await expect(landing.deviceImage()).toHaveAttribute("src", deviceFile(model));
        expect(await landing.deviceImage().getAttribute("alt")).toContain(model);
        await expect(landing.modelOption(model)).toHaveAttribute("aria-checked", "true");
        expect(await landing.sizeOf(landing.deviceBox())).toBe(before);
      }
    }
  });

  test("LL-25 the device box is as wide as the picture column and frameless, with a 44 px magnifier badge", async ({
    page,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    await landing.deviceBox().scrollIntoViewIfNeeded();
    await expect(landing.deviceImage()).toHaveAttribute("src", /monitor-c3-device-640/u);
    await expect(landing.deviceImage()).toHaveCSS("opacity", "1");
    const box = landing.deviceBox();
    const picture = await boxOf(landing.stepPicture(2));
    expect(Math.abs((await boxOf(box)).width - picture.width)).toBeLessThanOrEqual(1);
    expect(await landing.styleOf(box, "border-top-width")).toBe("0px");
    expect(await landing.styleOf(box, "border-top-left-radius")).toBe("0px");
    // Once the picture is on screen the box has no surface: the front stands on the page.
    expect(await landing.styleOf(box.locator("[data-loaded]"), "background-color")).toBe(
      "rgba(0, 0, 0, 0)",
    );
    expect(await landing.sizeOf(box.locator("[data-badge='magnifier']"))).toBe("44x44");
  });

  test("LL-26 the model selector is a radio group labelled Monitor model, five options 48 px high in rows of three and two on a phone, 44 px high in rows of three and two until --wide and five in a row from it, the chosen one filled with a check icon", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await page.setViewportSize(PHONE);
    await landing.openWithSteps();
    await landing.modelSelector().scrollIntoViewIfNeeded();
    await expect(page.getByText("Monitor model", { exact: true })).toBeVisible();
    const phone = await optionBoxes(landing.modelSelector());
    expectThreePlusTwo(phone, "390 px");
    expect(phone.map((option) => option.height)).toEqual([48, 48, 48, 48, 48]);
    await page.setViewportSize(NOTEBOOK);
    await landing.modelSelector().scrollIntoViewIfNeeded();
    const wide = await optionBoxes(landing.modelSelector());
    expectThreePlusTwo(wide, "1280 px");
    expect(wide.map((option) => option.height)).toEqual([44, 44, 44, 44, 44]);
    await page.setViewportSize({ width: 1360, height: 800 });
    await landing.modelSelector().scrollIntoViewIfNeeded();
    const large = await optionBoxes(landing.modelSelector());
    expectOneRowOfEqualWidth(large, "1360 px");
    expect(large.map((option) => option.height)).toEqual([44, 44, 44, 44, 44]);
    await page.setViewportSize(NOTEBOOK);
    await landing.modelSelector().scrollIntoViewIfNeeded();
    const chosen = landing.modelOption("MonitorC3");
    await expect(chosen.locator("svg[data-icon='check']")).toHaveCount(1);
    await expect(landing.modelOption("MonitorL15").locator("svg")).toHaveCount(0);
    expect(await landing.styleOf(chosen, "font-weight")).toBe("700");
    expect(await landing.styleOf(chosen, "background-color")).toBe(
      await landing.colourOfToken("--color-ink"),
    );
    expect(await landing.styleOf(landing.modelOption("MonitorL15"), "font-weight")).toBe("500");
    expect(await landing.styleOf(chosen, "border-top-width")).toBe("2px");
  });

  test("LL-26 UI-31 with any model chosen no model name breaks across lines and the option height and the rest of the page stay the same, at 360 to 1920 px", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    for (const [size, height] of [
      [PHONE_SMALL, 48],
      [PHONE, 48],
      [{ width: 1100, height: 800 }, 44],
      [COMPACT, 44],
      [NOTEBOOK, 44],
      [{ width: 1360, height: 800 }, 44],
      [LARGE, 44],
    ] as const) {
      await page.setViewportSize(size);
      await landing.openWithSteps();
      await landing.modelSelector().scrollIntoViewIfNeeded();
      const below = landing.stepHeading(3);
      const before = await landing.pageBox(below);
      for (const model of ["MonitorL15", "MonitorB8", "MonitorD3", "MonitorG1", "MonitorC3"]) {
        await landing.modelOption(model).click();
        const where = `${model} chosen at ${String(size.width)} px`;
        const options = await optionBoxes(landing.modelSelector());
        expect(
          options.map((option) => option.height),
          where,
        ).toEqual([height, height, height, height, height]);
        expect(await landing.labelLines(landing.modelSelector()), where).toEqual([1, 1, 1, 1, 1]);
        const after = await landing.pageBox(below);
        expect(after.y, `${where}: step 3 moved`).toBe(before.y);
      }
    }
  });

  for (const language of ["en", "uk"] as const) {
    test(`LL-26 LL-27 UI-31 with any option chosen no label of either selector breaks across lines at 360 and 390 px in ${language}`, async ({
      page,
    }) => {
      const landing = new LandingPage(page);
      await landing.useLook("light", language);
      for (const size of [PHONE_SMALL, PHONE]) {
        await page.setViewportSize(size);
        await landing.openWithSteps();
        for (const group of [landing.modelSelector(), landing.viewSelector()]) {
          await group.scrollIntoViewIfNeeded();
          const count = await group.getByRole("radio").count();
          for (let index = 0; index < count; index += 1) {
            await group.getByRole("radio").nth(index).click();
            const lines = await landing.labelLines(group);
            expect(lines, `option ${String(index)} chosen at ${String(size.width)} px`).toEqual(
              lines.map(() => 1),
            );
          }
        }
      }
    });
  }

  test("LL-27 MX-111 the view selector is a radio group labelled Part of the control panel with Patient, Monitor and Scenario in three equal columns at every width, and the picture box keeps its size", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    for (const size of [PHONE_SMALL, PHONE, COMPACT, NOTEBOOK]) {
      await page.setViewportSize(size);
      await landing.openWithSteps();
      await landing.viewSelector().scrollIntoViewIfNeeded();
      await expect(landing.viewSelector().getByRole("radio")).toHaveText([
        "Patient",
        "Monitor",
        "Scenario",
      ]);
      await expect(landing.viewOption("Patient")).toHaveAttribute("aria-checked", "true");
      await expect(landing.panelImage()).toHaveAttribute("src", /panel-patient-light-en-640/u);
      expectOneRowOfEqualWidth(
        await optionBoxes(landing.viewSelector()),
        `${String(size.width)} px`,
      );
      const before = await landing.sizeOf(landing.panelBox());
      for (const [name, file] of [
        ["Monitor", /panel-devices/u],
        ["Scenario", /panel-scenario/u],
        ["Patient", /panel-patient/u],
      ] as const) {
        await landing.viewOption(name).click();
        await expect(landing.panelImage()).toHaveAttribute("src", file);
        expect(await landing.sizeOf(landing.panelBox())).toBe(before);
      }
    }
  });

  test("LL-21 at 360 px the opened How it works has 16 px margins, no horizontal scroll, and every option of the selectors shows its whole label", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE_SMALL);
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    const first = await boxOf(landing.steps().first());
    expect(Math.abs(first.x - 16)).toBeLessThanOrEqual(1);
    expect(Math.abs(first.width - 328)).toBeLessThanOrEqual(1);
    expect(await landing.sizeOf(landing.stepNumber(1))).toBe("32x32");
    await landing.modelSelector().scrollIntoViewIfNeeded();
    const cut = await page
      .locator("[role='radio']")
      .evaluateAll((elements) =>
        elements
          .filter((element) => element.scrollWidth > element.clientWidth)
          .map((element) => element.textContent),
      );
    expect(cut).toEqual([]);
    await landing.scrollToSteps();
    expect(await landing.scrollsHorizontally()).toBe(false);
    await landing.stepsRegion().evaluate((region) => {
      region.scrollIntoView({ block: "end" });
    });
    expect(await landing.scrollsHorizontally()).toBe(false);
  });

  for (const name of THEMES) {
    test(`LL-17 the landing page in the ${name} theme has no WCAG violations at three sizes, with each error shown and with About open`, async ({
      page,
    }) => {
      const landing = new LandingPage(page);
      const theme = new ThemePage(page);
      await theme.useStored(name);
      await landing.open();
      await expect(theme.root()).toHaveAttribute("data-theme", name);
      for (const size of [COMPACT, LARGE, PHONE]) {
        await page.setViewportSize(size);
        await expectNoAxeViolations(page);
      }
      await page.setViewportSize(PHONE);
      await showBothErrors(page, landing);
      for (const size of [PHONE, NOTEBOOK]) {
        await page.setViewportSize(size);
        await expectNoAxeViolations(page);
      }
      for (const size of [PHONE, NOTEBOOK]) {
        await page.setViewportSize(size);
        await landing.aboutButton().click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await expectNoAxeViolations(page);
        await page.keyboard.press("Escape");
      }
    });
  }

  for (const name of THEMES) {
    test(`LL-33 the landing page with How it works open in the ${name} theme has no WCAG violations at a phone, a notebook and a large window`, async ({
      page,
    }) => {
      const landing = new LandingPage(page);
      const theme = new ThemePage(page);
      await theme.useStored(name);
      await landing.openWithSteps();
      await expect(theme.root()).toHaveAttribute("data-theme", name);
      for (const size of [PHONE, NOTEBOOK, LARGE]) {
        await page.setViewportSize(size);
        await landing.scrollToSteps();
        await expectNoAxeViolations(page);
        await landing.modelOption("MonitorG1").click();
        await landing.viewOption("Scenario").click();
        await expectNoAxeViolations(page);
        await landing.modelOption("MonitorC3").click();
        await landing.viewOption("Patient").click();
      }
    });
  }

  test("LL-17 the Tab order is language, theme, code field, Connect, New training, How it works and About, each with a visible focus ring", async ({
    page,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    const landing = new LandingPage(page);
    await landing.open();
    const reached: string[] = [];
    for (let press = 0; press < 7; press += 1) {
      await page.keyboard.press("Tab");
      const focused = page.locator(":focus");
      reached.push(
        await focused.evaluate((element): string => {
          const named = element.getAttribute("aria-label") ?? element.getAttribute("id");
          return named ?? element.textContent.trim();
        }),
      );
      const ring = await landing.styleOf(focused, "outline-width");
      expect(Number.parseFloat(ring)).toBeGreaterThanOrEqual(2);
    }
    expect(reached.map((name) => (name.startsWith("Switch to") ? "theme toggle" : name))).toEqual([
      "language",
      "theme toggle",
      "landing-code",
      "Connect",
      "New training",
      "How it works",
      "About",
    ]);
  });

  test("LL-28 the selectors are operated with the arrow keys, Home and End, which move the choice and the focus, and Tab enters a group at the chosen option", async ({
    page,
  }) => {
    await page.setViewportSize(COMPACT);
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    await landing.modelSelector().scrollIntoViewIfNeeded();
    await landing.modelOption("MonitorC3").focus();
    await page.keyboard.press("ArrowRight");
    await expect(landing.modelOption("MonitorL15")).toBeFocused();
    await expect(landing.modelOption("MonitorL15")).toHaveAttribute("aria-checked", "true");
    await expect(landing.deviceImage()).toHaveAttribute("src", /monitor-l15-device-640/u);
    await page.keyboard.press("End");
    await expect(landing.modelOption("MonitorG1")).toBeFocused();
    await expect(landing.deviceImage()).toHaveAttribute("src", /monitor-g1-device-640/u);
    await page.keyboard.press("ArrowRight");
    await expect(landing.modelOption("MonitorC3")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(landing.modelOption("MonitorG1")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(landing.modelOption("MonitorC3")).toBeFocused();
    await landing.viewOption("Patient").focus();
    await page.keyboard.press("End");
    await expect(landing.viewOption("Scenario")).toBeFocused();
    await expect(landing.panelImage()).toHaveAttribute("src", /panel-scenario/u);
    await page.keyboard.press("ArrowRight");
    await expect(landing.viewOption("Patient")).toBeFocused();
    await expect(landing.panelImage()).toHaveAttribute("src", /panel-patient-light-en-640/u);
    // Only the chosen option is in the Tab order of its group.
    await expect(landing.viewSelector().locator("[role='radio'][tabindex='0']")).toHaveCount(1);
    await expect(landing.modelSelector().locator("[role='radio'][tabindex='0']")).toHaveCount(1);
  });

  test("LL-28 the Tab order of the opened section is, per step, the picture button and then the choice group at its chosen option", async ({
    page,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    const landing = new LandingPage(page);
    await landing.openWithSteps();
    await landing.viewOption("Monitor").click();
    await landing.stepPicture(1).focus();
    const reached: string[] = [];
    for (let press = 0; press < 5; press += 1) {
      await page.keyboard.press("Tab");
      reached.push(
        await page.locator(":focus").evaluate((element): string => {
          return element.getAttribute("aria-label") ?? element.textContent.trim();
        }),
      );
    }
    expect(reached).toEqual([
      "Enlarge picture",
      "MonitorC3",
      "Enlarge picture",
      "Monitor",
      "Enlarge picture",
    ]);
  });
});
