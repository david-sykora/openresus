import { expect } from "@playwright/test";

import { PAGE_START_MS } from "./monitor-l15.page.js";
import { pauseClockAtStart } from "./page-clock.js";

import type { Locator, Page, Response } from "@playwright/test";

/** One picture file the page downloaded: its name without the hash, for example `panel-patient-light-en-640`, and its bytes. */
export interface PictureDownload {
  readonly name: string;
  readonly bytes: number;
}

/** The pictures of the set are the `.webp` files of the build: `/assets/panel-patient-light-en-640-a1B2c3D4.webp`. */
const PICTURE_PATH = /^\/assets\/(.+)-[A-Za-z0-9_-]{8}\.webp$/u;

/**
 * Records the picture files a page downloads, from the moment it is created: the name of each file
 * and the bytes of its body (LN-22, LN-27). A request that fails is recorded with 0 bytes.
 */
export class PictureDownloads {
  private readonly downloads: PictureDownload[] = [];
  private readonly running = new Set<Promise<void>>();

  public constructor(page: Page) {
    page.on("response", (response) => {
      const name = PICTURE_PATH.exec(new URL(response.url()).pathname)?.[1];
      if (name !== undefined) {
        const reading = this.record(name, response).then(() => {
          this.running.delete(reading);
        });
        this.running.add(reading);
      }
    });
  }

  private async record(name: string, response: Response): Promise<void> {
    try {
      this.downloads.push({ name, bytes: (await response.body()).length });
    } catch {
      // A response whose page was left before the body arrived counts as an empty download.
      this.downloads.push({ name, bytes: 0 });
    }
  }

  /** Waits until every response seen so far has been read, and returns all downloads in order. */
  public async all(): Promise<readonly PictureDownload[]> {
    while (this.running.size > 0) {
      await Promise.all([...this.running]);
    }
    return this.downloads;
  }

  /** The names of the downloads, in order. */
  public async names(): Promise<readonly string[]> {
    return (await this.all()).map((download) => download.name);
  }
}

/** The width of the document and of the viewport, in CSS pixels. */
export interface PageWidths {
  readonly document: number;
  readonly viewport: number;
}

/** The position and size of an element in the coordinates of the scrolling page. */
export interface PageBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The landing page at `/`. */
export class LandingPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** Czech catalogue, for a visual baseline. */
  public async useCzech(): Promise<void> {
    await this.page.addInitScript(() => {
      localStorage.setItem("openresus.locale", "cs");
    });
  }

  /** Ukrainian catalogue, for a visual baseline. */
  public async useUkrainian(): Promise<void> {
    await this.page.addInitScript(() => {
      localStorage.setItem("openresus.locale", "uk");
    });
  }

  /** Stores the theme and the language of the visitor before the page loads (LN-20). */
  public async useLook(theme: "light" | "dark", locale: "en" | "cs" | "uk"): Promise<void> {
    await this.page.addInitScript(
      ([storedTheme, storedLocale]) => {
        localStorage.setItem("openresus.theme", storedTheme ?? "");
        localStorage.setItem("openresus.locale", storedLocale ?? "");
      },
      [theme, locale],
    );
  }

  /** The pictures of "How it works", in the page and not in a dialog (LN-21). */
  public pictures(): Locator {
    return this.page.locator("main ol img");
  }

  /** The buttons that enlarge a picture, "Enlarge picture" in the language of the page (LN-24). */
  public enlargeButtons(): Locator {
    return this.page.getByRole("button", {
      name: /^(Enlarge picture|Zvětšit obrázek|Збільшити зображення)$/u,
    });
  }

  /** The dialog with the large picture (LN-24). */
  public dialog(): Locator {
    return this.page.getByRole("dialog");
  }

  /**
   * Pauses the page clock at {@link PAGE_START_MS} plus 100 ms before navigation,
   * so a baseline cannot show a moving time.
   */
  public async freezeClock(): Promise<void> {
    await pauseClockAtStart(this.page, PAGE_START_MS);
  }

  /** Opens `/` and waits for the fonts the baseline will draw. */
  public async open(): Promise<void> {
    await this.page.goto("/");
    await this.page.evaluate(async (): Promise<void> => {
      await document.fonts.ready;
    });
  }

  /** The code field of the landing page, in any language: a code, or a device link (LN-28..LN-30, LL-06). */
  public codeField(): Locator {
    return this.page.getByLabel(/^(Training code|Kód tréninku|Код тренування)$/u);
  }

  /** The row of the code field and the Connect button (LL-02). */
  public codeRow(): Locator {
    return this.page.locator("#landing-code").locator("xpath=../..");
  }

  /** The Connect button next to the code field (LL-07). */
  public connectButton(): Locator {
    return this.page.getByRole("button", { name: /^(Connect|Připojit|Підключити)$/u });
  }

  /** The New training button across the action column (LL-09); while it works its name is the busy text. */
  public createButton(): Locator {
    return this.page.getByRole("button", {
      name: /^(New training|Nový trénink|Нове тренування)$/u,
    });
  }

  /** The error lines of the first screen (LL-08, LL-10). */
  public alerts(): Locator {
    return this.page.getByRole("alert");
  }

  /** The control "How it works" in the bottom row; it scrolls to the section and opens nothing (LL-43). */
  public stepsToggle(): Locator {
    return this.page.getByRole("button", { name: /^(How it works|Jak to funguje|Як це працює)$/u });
  }

  /** The "About" action of the bottom row (LL-13). */
  public aboutButton(): Locator {
    return this.page.getByRole("button", { name: /^(About|O aplikaci|Про застосунок)$/u });
  }

  /** The line "Open source · GPL-3.0", text or link (LL-14). */
  public openSourceLine(): Locator {
    return this.page.getByText("Open source · GPL-3.0", { exact: true });
  }

  /** The Instagram text link of the bottom row; its text is the same in every language (LL-52). */
  public instagramLink(): Locator {
    return this.page.getByRole("link", { name: "Instagram", exact: true });
  }

  /** The Facebook text link of the bottom row; its text is the same in every language (LL-52). */
  public facebookLink(): Locator {
    return this.page.getByRole("link", { name: "Facebook", exact: true });
  }

  /** The bottom row of the first screen: the grid that holds the toggle, the line, the two text links and "About" (LL-02, LL-53). */
  public bottomRow(): Locator {
    return this.stepsToggle().locator("xpath=../..");
  }

  /**
   * Waits for the section "How it works" under the first screen and its four steps (LL-42). The section
   * mounts by itself after the first screen has painted; a page whose clock is paused never gets the idle
   * moment, so the first wheel turn, the way a visitor reaches it, mounts it (LL-44). The page is moved
   * by a pixel at most.
   */
  public async openHowItWorks(): Promise<void> {
    if ((await this.steps().count()) === 0) {
      await this.page.mouse.move(1, 1);
      await this.page.mouse.wheel(0, 1);
      // The wheel turn scrolls by a pixel smoothly; wait for the end of it, so it cannot move the page later.
      await expect.poll(() => this.scrollTop()).toBeGreaterThan(0);
    }
    await expect(this.steps()).toHaveCount(4);
  }

  /** The scroll position of the page, which scrolls inside the window, in CSS pixels (LL-42). */
  public async scrollTop(): Promise<number> {
    return this.page.evaluate(
      (): number => document.querySelector("main")?.parentElement?.scrollTop ?? -1,
    );
  }

  /** Sets the scroll position of the page and waits until it is there (the page clock may be paused, so no frame is awaited). */
  public async scrollPageTo(top: number): Promise<void> {
    await this.page.evaluate((target: number): void => {
      document.querySelector("main")?.parentElement?.scrollTo({ top: target, behavior: "instant" });
    }, top);
    await expect.poll(() => this.scrollTop()).toBe(top);
  }

  /** The visually hidden heading of the section, where the control moves the focus (LL-43). */
  public stepsHeading(): Locator {
    return this.page.getByRole("heading", {
      level: 2,
      name: /^(How it works|Jak to funguje|Як це працює)$/u,
    });
  }

  /** The first screen: the block under the header that is at least as high as the window (LL-05, LL-42). */
  public firstScreen(): Locator {
    return this.page.locator("main > div").first();
  }

  /** Opens `/` and then waits for "How it works", for a test of the section. */
  public async openWithSteps(): Promise<void> {
    await this.open();
    await this.openHowItWorks();
  }

  /**
   * Types a text into the code field key by key, as a keyboard-wedge QR code scanner does, then
   * presses Enter when `pressEnter` is set (most scanners send it after the text, LN-30).
   */
  public async scan(text: string, pressEnter: boolean): Promise<void> {
    await this.codeField().focus();
    await this.page.keyboard.type(text);
    if (pressEnter) {
      await this.page.keyboard.press("Enter");
    }
  }

  /** The number of lines the text of an element is drawn on (a wrapped label counts more than one). */
  public async textLines(locator: Locator): Promise<number> {
    return locator.evaluate((element): number => {
      const tops = new Set<number>();
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          tops.add(Math.round(rect.top));
        }
      }
      return tops.size;
    });
  }

  /** The width of the document and of the viewport, to see that the page does not scroll sideways. */
  public async pageWidths(): Promise<PageWidths> {
    return this.page.evaluate((): PageWidths => ({
      document: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }));
  }

  /** The medical disclaimer under "New training" on the first screen, in any language (LL-11). */
  public disclaimer(): Locator {
    return this.page
      .locator("main p")
      .filter({
        hasText:
          /OpenResus is a tool for training in acute care|OpenResus je nástroj na trénink akutních stavů|OpenResus — інструмент для тренування невідкладних станів/u,
      })
      .first();
  }

  /** The page header. */
  public header(): Locator {
    return this.page.getByRole("banner");
  }

  /** Every link of the page: on the first screen the open-source line, Instagram and Facebook (LL-54) and, in the dialog, the repository, when the address is set (LL-14). */
  public links(): Locator {
    return this.page.getByRole("link");
  }

  /** The headline of the first screen. */
  public headline(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  /** The four steps of "How it works" (LL-21). */
  public steps(): Locator {
    return this.page.locator("ol > li");
  }

  /** The headings of the four steps. */
  public stepHeadings(): Locator {
    return this.page.getByRole("heading", { level: 3 });
  }

  /** The feature list items of one step, counted from 1. */
  public features(step: number): Locator {
    return this.steps()
      .nth(step - 1)
      .locator("ul > li");
  }

  /** The section "How it works" under the first screen (LL-20, LL-42). */
  public stepsRegion(): Locator {
    return this.page.locator("#landing-steps-region");
  }

  /** The model selector of step 2, a radio group (LL-26). */
  public modelSelector(): Locator {
    return this.page.getByRole("radiogroup", {
      name: /^(Monitor model|Model monitoru|Модель монітора)$/u,
    });
  }

  /** The view selector of step 3, a radio group (LL-27). */
  public viewSelector(): Locator {
    return this.page.getByRole("radiogroup", {
      name: /^(Part of the control panel|Část ovládacího panelu|Частина панелі керування)$/u,
    });
  }

  /** One option of the model selector, for example `MonitorL15`. */
  public modelOption(model: string): Locator {
    return this.modelSelector().getByRole("radio", { name: model });
  }

  /** One option of the view selector, for example `Scenario`. */
  public viewOption(view: string): Locator {
    return this.viewSelector().getByRole("radio", { name: view });
  }

  /** The picture of step 2. */
  public deviceImage(): Locator {
    return this.deviceBox().locator("img");
  }

  /** The picture of step 3. */
  public panelImage(): Locator {
    return this.panelBox().locator("img");
  }

  /** The fixed box of the device picture of step 2, which never changes its size (LL-25). */
  public deviceBox(): Locator {
    return this.page.locator("#landing-device-box");
  }

  /** The 16:10 frame of the picture of step 3, which has a fixed size (LL-24). */
  public panelBox(): Locator {
    return this.steps().nth(2).locator("figure");
  }

  /**
   * The number of lines the label of each option of a radio group is drawn on. A label of one word
   * (a model name) is on one line unless the browser breaks inside the word (UI-31).
   */
  public async labelLines(group: Locator): Promise<readonly number[]> {
    return group.getByRole("radio").evaluateAll((options) =>
      options.map((option) => {
        const label = option.querySelector("span");
        if (label === null) {
          return 0;
        }
        const range = document.createRange();
        range.selectNodeContents(label);
        return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
      }),
    );
  }

  /** The heading of a step, counted from 1 (LL-21). */
  public stepHeading(step: number): Locator {
    return this.steps()
      .nth(step - 1)
      .getByRole("heading", { level: 3 });
  }

  /** The sentence under the heading of a step, counted from 1. */
  public stepLead(step: number): Locator {
    return this.steps()
      .nth(step - 1)
      .locator(":scope > p");
  }

  /** The number circle of a step, counted from 1; it is hidden from readers (LL-21). */
  public stepNumber(step: number): Locator {
    return this.steps()
      .nth(step - 1)
      .locator(":scope > div > span");
  }

  /** The picture button of a step, "Enlarge picture", counted from 1 (LL-24). */
  public stepPicture(step: number): Locator {
    return this.steps()
      .nth(step - 1)
      .getByRole("button", { name: /^(Enlarge picture|Zvětšit obrázek|Збільшити зображення)$/u });
  }

  /** The picture block of a step: the picture and, for steps 2 and 3, its selector (LL-21, LL-22). */
  public stepMedia(step: number): Locator {
    return this.steps()
      .nth(step - 1)
      .locator(":scope > div:nth-child(3)");
  }

  /** The bullet list of a step, counted from 1. */
  public stepBullets(step: number): Locator {
    return this.steps()
      .nth(step - 1)
      .locator(":scope > ul");
  }

  /** Waits for "How it works" and scrolls its section to the top of the viewport, for a baseline. */
  public async scrollToSteps(): Promise<void> {
    await this.openHowItWorks();
    await this.stepsRegion().evaluate((region) => {
      region.scrollIntoView({ block: "start" });
    });
    await this.waitForVisiblePictures();
  }

  /** Waits for "How it works" and scrolls the step `step` (counted from 1) to the top of the viewport, for a baseline. */
  public async scrollToStep(step: number): Promise<void> {
    await this.openHowItWorks();
    await this.steps()
      .nth(step - 1)
      .evaluate((item) => {
        item.scrollIntoView({ block: "start" });
      });
    await this.waitForVisiblePictures();
  }

  /**
   * Waits until every picture that is in the viewport has loaded and has faded in completely (lazy
   * pictures load on scroll and fade in over 150 ms), so a baseline never shows a half-faded picture.
   */
  public async waitForVisiblePictures(): Promise<void> {
    await this.page.waitForFunction((): boolean =>
      Array.from(document.images)
        .filter((image) => {
          const box = image.getBoundingClientRect();
          return box.bottom > 0 && box.top < window.innerHeight;
        })
        .every(
          (image) =>
            image.complete && image.naturalWidth > 0 && getComputedStyle(image).opacity === "1",
        ),
    );
  }

  /**
   * The box of an element in the coordinates of the page: `y` counts from the top of the scrolling
   * page, so boxes read at different scroll positions can be compared.
   */
  public async pageBox(locator: Locator): Promise<PageBox> {
    return locator.evaluate((element): PageBox => {
      const box = element.getBoundingClientRect();
      const scrolled = document.querySelector("main")?.parentElement?.scrollTop ?? 0;
      return { x: box.x, y: box.y + scrolled, width: box.width, height: box.height };
    });
  }

  /** The size of an element in CSS pixels. */
  public async sizeOf(locator: Locator): Promise<string> {
    const box = await locator.boundingBox();
    if (box === null) {
      throw new Error("The element is not visible.");
    }
    return `${String(Math.round(box.width))}x${String(Math.round(box.height))}`;
  }

  /** Whether any scrolling container or the document is wider than its box. */
  public async scrollsHorizontally(): Promise<boolean> {
    return this.page.evaluate((): boolean => {
      const wide = (element: Element): boolean => element.scrollWidth > element.clientWidth;
      if (wide(document.documentElement) || wide(document.body)) {
        return true;
      }
      return Array.from(document.querySelectorAll("*")).some(
        (element) => /auto|scroll/u.test(getComputedStyle(element).overflowX) && wide(element),
      );
    });
  }

  /** Whether the document or the scrolling page is taller than the window, so that it scrolls vertically (LL-05). */
  public async scrollsVertically(): Promise<boolean> {
    return this.page.evaluate((): boolean => {
      const tall = (element: Element): boolean => element.scrollHeight > element.clientHeight;
      return (
        tall(document.documentElement) ||
        Array.from(document.querySelectorAll("*")).some(
          (element) => /auto|scroll/u.test(getComputedStyle(element).overflowY) && tall(element),
        )
      );
    });
  }

  /** A computed style of an element, for example `font-size`. */
  public async styleOf(locator: Locator, property: string): Promise<string> {
    return locator.evaluate(
      (element, name): string => getComputedStyle(element).getPropertyValue(name),
      property,
    );
  }

  /** The browser's computed colour of a token, for example `--color-accent` as `rgb(36, 87, 197)`. */
  public async colourOfToken(token: string): Promise<string> {
    return this.page.evaluate((name: string): string => {
      const probe = document.createElement("span");
      probe.style.color = `var(${name})`;
      document.body.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    }, token);
  }
}
