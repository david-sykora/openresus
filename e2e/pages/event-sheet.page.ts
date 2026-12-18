import type { Locator, Page } from "@playwright/test";

/**
 * The event dialog "Record an event" of the dock (CR-24, MX-82). Names are English; a visual test
 * that uses Czech passes the Czech name of the title.
 */
export class EventSheetPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /**
   * The button of the dock: "+ Event" below 700 px and "+ Record an event" from it, in every
   * language (MX-80).
   */
  public opener(): Locator {
    return this.page.getByRole("button", {
      name: /^\+ (Event|Record an event|Událost|Zapsat událost|Подія|Записати подію)$/u,
    });
  }

  /** Opens the sheet with the dock's button. */
  public async open(): Promise<void> {
    await this.opener().click();
    await this.dialog().waitFor({ state: "visible" });
  }

  /** The sheet, a dialog named by its title. */
  public dialog(): Locator {
    return this.page.getByRole("dialog", {
      name: /^(Record an event|Zapsat událost|Записати подію)$/u,
    });
  }

  /** The × close button of the sheet. */
  public closeButton(): Locator {
    return this.dialog().getByRole("button", { name: /^(Close|Zavřít|Закрити)$/u });
  }

  /** One of the choices of the time ("now …", "−30 s", "other…"). */
  public time(name: string | RegExp): Locator {
    return this.dialog().getByRole("radio", { name });
  }

  /** The "Close after recording" checkbox. */
  public closeAfter(): Locator {
    return this.dialog().getByRole("checkbox", { name: /Close after recording|Zavřít po zápisu/u });
  }

  /** A dose button, by its accessible name ("Adrenaline 1 mg"). */
  public dose(name: string | RegExp): Locator {
    return this.dialog().getByRole("button", { name });
  }

  /** A call, procedure or state tile, by name. */
  public tile(name: string | RegExp): Locator {
    return this.dialog().getByRole("button", { name });
  }

  /** The tally of a drug row ("1× · 1:00 · 0:10 ago", "not given yet"). */
  public tally(drugRow: string | RegExp): Locator {
    return this.dialog().getByRole("listitem").filter({ hasText: drugRow }).locator("span").last();
  }

  /** The note field and its save button. */
  public note(): Locator {
    return this.dialog().getByRole("textbox", { name: /^(Note|Poznámka|Примітка)$/u });
  }

  /** The "Save" button of the note. */
  public noteSave(): Locator {
    return this.dialog().getByRole("button", { name: /^(Save|Uložit|Зберегти)$/u });
  }
}
