import { PatientTabPage } from "./patient-tab.page.js";

import type { Locator, Page } from "@playwright/test";

/**
 * The NIBP dialog of the channel NIBP, opened by its sliders icon, and its "Fail now" dialog
 * (MX-65). Selectors prefer role and accessible name (TE-11); all locales are accepted.
 */
export class NibpGroupPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** Opens the dialog with the sliders icon of NIBP on the run screen and waits until it is there (MX-65). */
  public async open(): Promise<void> {
    await new PatientTabPage(this.page).advancedIcon("nibp").click();
    await this.group().waitFor({ state: "visible" });
  }

  /** "Done" of the dialog, which closes it so that the rest of the page can be used again (MX-65). */
  public async close(): Promise<void> {
    await this.group()
      .getByRole("button", { name: /^(Done|Hotovo|Готово)$/u })
      .click();
    await this.group().waitFor({ state: "hidden" });
  }

  /** The dialog "Blood pressure (NIBP)" (MX-65); it holds what the group held. */
  public group(): Locator {
    return this.page.getByRole("dialog", {
      name: /^(Blood pressure \(NIBP\)|Krevní tlak \(NIBP\)|Артеріальний тиск \(NIBP\))$/u,
    });
  }

  /** "Next measurement fails". */
  public armSelect(): Locator {
    return this.group().getByLabel(
      /^(Next measurement fails|Příští měření selže|Наступне вимірювання невдале)$/u,
    );
  }

  /** The quiet link that clears the armed failure. */
  public disarm(): Locator {
    return this.group().getByRole("button", {
      name: /^(Cancel the failure of the next measurement|Zrušit selhání příštího měření|Скасувати збій наступного вимірювання)$/u,
    });
  }

  /** The secondary button that opens the dialog. */
  public failNow(): Locator {
    return this.group().getByRole("button", { name: /^(Fail now|Selhat teď|Збій зараз)$/u });
  }

  /** "Measuring…". */
  public measuringLine(): Locator {
    return this.group().getByText(/^(Measuring…|Měří se…|Вимірювання…)$/u);
  }

  /** The "Fail now" dialog. */
  public dialog(): Locator {
    return this.page.getByRole("dialog", { name: /^(Fail now|Selhat teď|Збій зараз)$/u });
  }

  /** The kind select of the dialog. */
  public dialogKind(): Locator {
    return this.dialog().getByLabel(/^(Kind of failure|Druh selhání|Вид збою)$/u);
  }

  /** "Fail", the primary button of the dialog. */
  public dialogFail(): Locator {
    return this.dialog().getByRole("button", { name: /^(Fail|Selhat|Викликати збій)$/u });
  }

  /** "Cancel", the quiet button of the dialog. */
  public dialogCancel(): Locator {
    return this.dialog().getByRole("button", { name: /^(Cancel|Zrušit)$/u });
  }

  /** The muted line of the dialog while no measurement is running. */
  public dialogIdle(): Locator {
    return this.dialog().getByText(
      /^(No measurement is running|Měření neprobíhá|Вимірювання не виконується)$/u,
    );
  }
}
