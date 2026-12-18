import type { Locator, Page } from "@playwright/test";

/** The three states of the developer route `/dev/twelve-lead`. */
export type TwelveLeadState = "empty" | "list" | "sheet";

/** The text of the model in the list of the developer route: the name of MonitorL15. */
export const MODEL_NAME = "MonitorL15";

/**
 * Page object of the shared 12-lead view. On the developer route `/dev/twelve-lead` it is a
 * 1920 x 1080 stage with a plain placeholder for the device art and the view fed with two fixed
 * records (`open`); on a device page (`/d/<CODE>/<model>`) the same locators find the records
 * button, the list and the sheet that the device publishes. Texts are the English catalogue (the
 * config pins the locale, and the device page shows the language of the device's setup, TL-13).
 */
export class TwelveLeadPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /**
   * The stage box of the page that is scaled to the viewport: the first one in the page. While a
   * record is open the sheet has its own overlay stage after it (ADR 0026).
   */
  public stage(): Locator {
    return this.page.getByTestId("fixed-stage").first();
  }

  /** The "Records (n)" button. */
  public recordsButton(): Locator {
    return this.page.getByRole("button", { name: /^Records \(\d+\)$/ });
  }

  /** The list of records above the button. */
  public list(): Locator {
    return this.page.getByRole("list", { name: "12-lead records" });
  }

  /** The rows of the list, newest first. */
  public listRows(): Locator {
    return this.list().getByRole("button");
  }

  /** The row of a record by its number, for example `#2`. */
  public listRow(number: number): Locator {
    return this.list().getByRole("button", { name: `#${String(number)} · ` });
  }

  /** The sheet. */
  public sheet(): Locator {
    return this.page.getByRole("dialog", { name: "12-lead ECG" });
  }

  /** The cells of the sheet: twelve leads and the lead II strip. */
  public cells(): Locator {
    return this.sheet().locator("g[data-lead]");
  }

  /** The close button of the sheet. */
  public closeButton(): Locator {
    return this.sheet().getByRole("button", { name: "Close" });
  }

  /** The header line of the sheet as one text. */
  public async headerText(): Promise<string> {
    return (await this.sheet().getByRole("img").getAttribute("aria-label")) ?? "";
  }

  /**
   * The markup of the grid part of the sheet as one text: the paper, the calibration pulses and column
   * marks, the twelve cells and the lead II strip, without the header line and the text that names it
   * (TL-10: the part of the view that depends on the record's signal only).
   */
  public async gridMarkup(): Promise<string> {
    return this.sheet()
      .getByRole("img")
      .evaluate((svg: Element): string => {
        const copy = svg.cloneNode(true);
        if (!(copy instanceof SVGElement)) {
          throw new Error("The sheet is not an SVG element.");
        }
        copy.removeAttribute("aria-label");
        for (const header of copy.querySelectorAll(":scope > text")) {
          header.remove();
        }
        return new XMLSerializer().serializeToString(copy);
      });
  }

  /** Opens the route in a state and waits until the stage and the fonts are ready. */
  public async open(state: TwelveLeadState): Promise<void> {
    await this.page.goto(`/dev/twelve-lead?state=${state}`);
    await this.stage().waitFor();
    await this.page.evaluate(async (): Promise<void> => {
      await document.fonts.ready;
    });
  }

  /** Resizes the viewport; the stage follows asynchronously. */
  public async resize(width: number, height: number): Promise<void> {
    await this.page.setViewportSize({ width, height });
  }

  /** The scale of the overlay stage of the open sheet (the last stage of the page, ADR 0026). */
  public async overlayStageScale(): Promise<number> {
    return this.page
      .getByTestId("fixed-stage")
      .last()
      .evaluate(
        (element: HTMLElement): number => new DOMMatrix(getComputedStyle(element).transform).a,
      );
  }

  /** The scale the stage has right now. */
  public async stageScale(): Promise<number> {
    return this.stage().evaluate(
      (element: HTMLElement): number => new DOMMatrix(getComputedStyle(element).transform).a,
    );
  }
}
