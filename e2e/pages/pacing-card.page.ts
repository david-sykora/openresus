import type { Locator, Page } from "@playwright/test";

/**
 * The Pacing dialog and the pacing chip of the header (MX-33, MX-34). Selectors prefer role and
 * accessible name (TE-11); both locales are accepted.
 */
export class PacingDialogPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** The dialog; absent while it is closed. */
  public dialog(): Locator {
    return this.page.getByRole("dialog", { name: /^(Pacing|Stimulace|Стимуляція)$/u });
  }

  /** The × button of the dialog. */
  public close(): Locator {
    return this.dialog().getByRole("button", { name: /^(Close|Zavřít|Закрити)$/u });
  }

  /** The capture line of the dialog, a polite live region. */
  public captureLine(): Locator {
    return this.dialog()
      .getByRole("status")
      .filter({
        hasText:
          /^(Captured electrically|Captured mechanically|No capture|Zachyceno elektricky|Zachyceno mechanicky|Bez zachycení|Електричне захоплення|Механічне захоплення|Без захоплення)$/u,
      });
  }

  /** One readout row of a pacing device. */
  public readout(text: string | RegExp): Locator {
    return this.dialog().getByRole("listitem").filter({ hasText: text });
  }

  /** A stepper of the dialog by its group name. */
  public stepper(name: string | RegExp): Locator {
    return this.dialog().getByRole("group", { name, exact: typeof name === "string" });
  }

  /** The minus or plus button of a stepper. */
  public stepButton(name: string | RegExp, direction: "Decrease" | "Increase"): Locator {
    const label = direction === "Decrease" ? /^(Decrease|Snížit)$/u : /^(Increase|Zvýšit)$/u;
    return this.stepper(name).getByRole("button", { name: label });
  }

  /** The value button of a stepper, whose name carries the value. */
  public stepValue(name: string | RegExp): Locator {
    return this.stepper(name).getByRole("button", { name: /^(Value|Hodnota|Значення) \d+$/u });
  }

  /** The switch of mechanical capture. */
  public mechanical(): Locator {
    return this.dialog().getByRole("button", {
      name: /^(Mechanical capture|Mechanické zachycení|Механічне захоплення) (On|Off|Zap|Vyp)$/u,
    });
  }

  /** "Apply". */
  public apply(): Locator {
    return this.dialog().getByRole("button", { name: /^(Apply|Použít|Застосувати)$/u });
  }

  /** The pacing chip of the header (it shows only while a device paces). */
  public chip(): Locator {
    return this.page.getByRole("button", { name: /^(Pacing|Stimulace|Стимуляція) · [^,]+, / });
  }
}
