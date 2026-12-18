import { expect } from "@playwright/test";

import { PAGE_START_MS } from "./monitor-l15.page.js";
import { pauseClockAtStart } from "./page-clock.js";

import type { Locator, Page } from "@playwright/test";

/** The width of the document and of the viewport, in CSS pixels (MP-23). */
export interface PickerWidths {
  readonly document: number;
  readonly viewport: number;
}

/** The size of a box in CSS pixels. */
export interface PickerBox {
  readonly width: number;
  readonly height: number;
}

/** The position and size of a box in CSS pixels. */
export interface PickerPlacedBox extends PickerBox {
  readonly x: number;
  readonly y: number;
}

/** How a `sizes` value compares with the width a picture is drawn at (MP-31). */
export interface DrawnPicture {
  /** The `sizes` attribute of the image. */
  readonly sizes: string;
  /** The width of the box of the image, in CSS pixels. */
  readonly width: number;
  /** The width the first entry of `sizes` that matches the window gives, as the browser resolves it. */
  readonly expected: number;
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

/** The participant's picker at `/d/<code>` (MP-20..MP-25, SX-81, SX-82): the heading, the line "Training <code>" and one card per model (MP-28). */
export class DevicePickerPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** Stores the language of the visitor before the page loads. */
  public async useLanguage(locale: "en" | "cs" | "uk"): Promise<void> {
    await this.page.addInitScript((stored: string) => {
      localStorage.setItem("openresus.locale", stored);
    }, locale);
  }

  /** Pauses the page clock shortly after the start, so that nothing depends on the time of the run. */
  public async freezeClock(): Promise<void> {
    await pauseClockAtStart(this.page, PAGE_START_MS);
  }

  /** Opens `/d/<code>`. */
  public async open(code: string): Promise<void> {
    await this.page.goto(`/d/${code}`);
  }

  /** The heading "Choose a device" in any language. */
  public heading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  /** The line "Training <code>": the word and the code (SX-81, SX-82). */
  public trainingLine(): Locator {
    return this.page
      .locator("main p")
      .filter({ hasText: /^(Training|Trénink|Тренування) [A-Z0-9]{6}$/u });
  }

  /** The code of the line "Training <code>", in the mono font (SX-81). */
  public code(): Locator {
    return this.trainingLine().locator("span").last();
  }

  /** The plain header: the logo tile and the name "OpenResus" as text (SX-81). */
  public header(): Locator {
    return this.page.getByRole("banner");
  }

  /** The navigation with one row per model. */
  public models(): Locator {
    return this.page.getByRole("navigation");
  }

  /** The row of a model that can be opened: a link. */
  public link(model: string): Locator {
    return this.page.getByRole("link", { name: model, exact: true });
  }

  /** The row of a model the chosen scenario locks: a disabled group. */
  public lockedRow(model: string): Locator {
    return this.page.getByRole("group", { name: model, exact: true });
  }

  /** Every row of the list, link or locked. */
  public rows(): Locator {
    return this.page.locator("main li > a, main li > [aria-disabled='true']");
  }

  /** The band with the device picture at the top of a card (MP-28, MP-29). */
  public band(card: Locator): Locator {
    return card.locator(":scope > div").first();
  }

  /** The device picture of a card. */
  public picture(card: Locator): Locator {
    return card.locator("img");
  }

  /** Every device picture of the list, in the order of the cards. */
  public pictures(): Locator {
    return this.page.locator("main li img");
  }

  /**
   * Waits until every picture whose box is in the window has loaded, so a screenshot or a measurement
   * does not depend on the time the files take (MP-34). A picture below the fold is not requested
   * until it comes near, so it is not waited for.
   */
  public async waitForVisiblePictures(): Promise<void> {
    await expect
      .poll(() =>
        this.page.evaluate((): boolean =>
          Array.from(document.querySelectorAll("main li img")).every((image) => {
            const box = image.getBoundingClientRect();
            const inWindow =
              box.bottom >= 0 &&
              box.top <= window.innerHeight &&
              box.right >= 0 &&
              box.left <= window.innerWidth;
            // The box says it is loaded once the picture has fired its event and fades in.
            return (
              !inWindow ||
              (image instanceof HTMLImageElement &&
                image.naturalWidth > 0 &&
                image.parentElement?.getAttribute("data-loaded") === "true")
            );
          }),
        ),
      )
      .toBe(true);
  }

  /** Scrolls every card into view one after the other and waits until all its pictures have loaded. */
  public async loadAllPictures(): Promise<void> {
    for (const card of await this.rows().all()) {
      await card.scrollIntoViewIfNeeded();
      await this.waitForVisiblePictures();
    }
  }

  /** Reads the `sizes` of a picture and the width its box has at the window width of now (MP-31). */
  public async drawnPicture(image: Locator): Promise<DrawnPicture> {
    const sizes = (await image.getAttribute("sizes")) ?? "";
    const entries = sizesEntries(sizes);
    const measured = await image.evaluate(
      (element: HTMLImageElement, list: readonly SizesEntry[]) => {
        const entry = list.find(
          (candidate) =>
            candidate.media === undefined || window.matchMedia(candidate.media).matches,
        );
        const probe = document.createElement("div");
        probe.style.cssText = `position:absolute;visibility:hidden;width:${entry?.length ?? "0px"}`;
        document.body.append(probe);
        const expected = probe.getBoundingClientRect().width;
        probe.remove();
        return { width: element.getBoundingClientRect().width, expected };
      },
      entries,
    );
    return { sizes, ...measured };
  }

  /** Starts to add up the layout shifts of the page, from the start of the page. */
  public async trackLayoutShift(): Promise<void> {
    await this.page.addInitScript((): void => {
      Reflect.set(window, "layoutShiftTotal", 0);
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const value: unknown = Reflect.get(entry, "value");
          const total: unknown = Reflect.get(window, "layoutShiftTotal");
          if (typeof value === "number") {
            Reflect.set(
              window,
              "layoutShiftTotal",
              (typeof total === "number" ? total : 0) + value,
            );
          }
        }
      });
      observer.observe({ type: "layout-shift", buffered: true });
      Reflect.set(window, "layoutShiftObserver", observer);
    });
  }

  /**
   * The layout shift added up since the last reset. A reset forgets what happened until now, so the
   * count starts at a state of the page (MP-34).
   */
  public async layoutShift(reset = false): Promise<number> {
    return this.page.evaluate((forget: boolean): number => {
      const observer: unknown = Reflect.get(window, "layoutShiftObserver");
      const pending = observer instanceof PerformanceObserver ? observer.takeRecords() : [];
      let total = 0;
      for (const entry of pending) {
        const value: unknown = Reflect.get(entry, "value");
        total += typeof value === "number" ? value : 0;
      }
      const before: unknown = Reflect.get(window, "layoutShiftTotal");
      const sum = forget ? 0 : (typeof before === "number" ? before : 0) + total;
      Reflect.set(window, "layoutShiftTotal", sum);
      return sum;
    }, reset);
  }

  /** The way back to the landing page of an error state. */
  public backLink(name: string): Locator {
    return this.page.getByRole("link", { name });
  }

  /** The width of the document and of the viewport. */
  public async widths(): Promise<PickerWidths> {
    return this.page.evaluate((): PickerWidths => ({
      document: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }));
  }

  /** Whether the page or any scrolling box of it scrolls sideways. */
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

  /** The position and size of the box of an element; all zero when it has none. */
  public async boxOf(locator: Locator): Promise<PickerPlacedBox> {
    const box = await locator.boundingBox();
    return { x: box?.x ?? 0, y: box?.y ?? 0, width: box?.width ?? 0, height: box?.height ?? 0 };
  }

  /** The size of the box of an element. */
  public async sizeOf(locator: Locator): Promise<PickerBox> {
    const box = await locator.boundingBox();
    return { width: box?.width ?? 0, height: box?.height ?? 0 };
  }
}
