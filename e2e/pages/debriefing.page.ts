import { ControlPanelPage } from "./control-panel.page.js";

import type { Locator, Page } from "@playwright/test";

/** The debriefing of the control panel, shown in the frame (MX-94). Names are English; a Czech visual test passes Czech names. */
export class DebriefingPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** Opens "More › Debriefing": the debriefing in the frame (MX-94). */
  public async openFrame(): Promise<void> {
    await new ControlPanelPage(this.page).openDebriefing();
  }

  /** The section of the debriefing in the frame. */
  public region(): Locator {
    return this.page.getByRole("region", { name: /^(Debriefing|Дебрифінг)$/u });
  }

  /** The text of one key-time tile: its label, value and detail (`task:<id>` for a key task of a scenario). */
  public tile(
    id: "cpr" | "firstShock" | "adrenaline" | "shocks" | "rosc" | "runLength" | `task:${string}`,
  ): Locator {
    return this.region().locator(`[data-tile="${id}"]`);
  }

  /** The header button of the card of a category (`airway`, `breathing`, ...). */
  public cardHead(categoryId: string): Locator {
    return this.region().locator(`#debrief-head-${categoryId}`);
  }

  /** The expanded part of a card. */
  public cardPanel(categoryId: string): Locator {
    return this.region().locator(`#debrief-panel-${categoryId}`);
  }

  /** A row of the chronological list, by its text. */
  public entry(name: string | RegExp): Locator {
    return this.region().locator("button[id^='debrief-row-']").filter({ hasText: name });
  }

  /** The segmented control of the compact layout. */
  public view(name: string | RegExp): Locator {
    return this.region().getByRole("radio", { name });
  }

  /**
   * Shows the chronological list. Below `--wide` the view has one pane at a time, so the
   * segmented control is used; from `--wide` both columns are shown and nothing is clicked.
   */
  public async showChronology(): Promise<void> {
    const radio = this.view(/^(Chronological|Chronologicky|Хронологічно)$/u);
    if ((await radio.count()) > 0 && (await radio.getAttribute("aria-checked")) !== "true") {
      await radio.click();
    }
  }

  /** The "Only A–E" toggle. */
  public onlyAssessment(): Locator {
    return this.region().getByRole("button", {
      name: /^(Only A–E|Jen A–E|Only tasks|Jen úkoly|Лише A–E|Лише завдання) /,
    });
  }

  /** The card "Run timeline" with the run timeline (CR-26). */
  public timeline(): Locator {
    return this.region().getByRole("region", {
      name: /^(Run timeline|Časová osa běhu|Часова шкала прогону)$/u,
    });
  }

  /** The "+ Record later" button. */
  public lateEntry(): Locator {
    return this.region().getByRole("button", {
      name: /^(\+ Record later|\+ Zapsat dodatečně|\+ Записати пізніше)$/u,
    });
  }

  /** The correction dialog "Edit entry". */
  public correctionDialog(): Locator {
    return this.page.getByRole("dialog", {
      name: /^(Edit entry|Upravit záznam|Редагувати запис)$/u,
    });
  }

  /** The note dialog "Note on entry". */
  public annotationDialog(): Locator {
    return this.page.getByRole("dialog", {
      name: /^(Note on entry|Poznámka k záznamu|Примітка до запису)$/u,
    });
  }
}
