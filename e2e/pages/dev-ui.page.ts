import { expect } from "@playwright/test";

import type { Locator, Page } from "@playwright/test";

/** The component gallery at `/dev/ui`. Texts are the English catalogue. */
export class DevUiPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /**
   * Opens the gallery and waits until the app has drawn its header. The document is only the
   * viewport high until then, so a screenshot taken at once showed that short page under load.
   */
  public async open(): Promise<void> {
    await this.page.goto("/dev/ui");
    await expect(this.header()).toBeVisible();
  }

  /** The page header: the plain header of the app pages (LK-05). */
  public header(): Locator {
    return this.page.getByRole("banner");
  }

  /** The language select of the header, in English or Ukrainian. */
  public languageSelect(): Locator {
    return this.page.getByRole("combobox", { name: /^(Language|Мова)$/u });
  }

  /** The theme button of the header, in English. */
  public themeButton(): Locator {
    return this.page.getByRole("button", { name: /^Switch to (dark|light) mode$/u });
  }

  /** An ink button of the section of the shared components by its exact name (LK-02). */
  public inkButton(name: string): Locator {
    return this.page.getByRole("button", { name, exact: true });
  }

  /** The ink button that is busy and draws no spinner (LK-12). */
  public busyPlainInkButton(): Locator {
    return this.page.getByRole("button", { name: "Join (busy, no spinner)", exact: true });
  }

  /** The toggle of the split disclosure of that section (LK-12). */
  public splitToggle(): Locator {
    return this.page.getByRole("button", { name: "Split toggle", exact: true });
  }

  /** The region the split toggle opens; it is in the document while it is closed, but hidden (LK-12). */
  public splitRegion(): Locator {
    return this.page.locator("[id$='-disclosure-split']");
  }

  /** A code field of that section by its exact label (LK-03). */
  public codeField(label: string): Locator {
    return this.page.getByLabel(label, { exact: true });
  }

  /** The options of a choice group of that section by the name of the group (LK-04). */
  public choiceOptions(group: string): Locator {
    return this.page.getByRole("radiogroup", { name: group, exact: true }).getByRole("radio");
  }

  /** The button that opens the adaptive dialog (LK-09). */
  public adaptiveOpener(): Locator {
    return this.page.getByRole("button", { name: "Open adaptive dialog", exact: true });
  }

  /** The adaptive dialog while it is open (LK-09). */
  public adaptiveDialog(): Locator {
    return this.page.getByRole("dialog", { name: "About the app", exact: true });
  }

  /** A fader (`role="slider"`) of the run-screen section by its exact name (MX-01, MX-02). */
  public fader(name: string): Locator {
    return this.page.getByRole("slider", { name, exact: true });
  }

  /** The track inside a fader: the box that the fill and the line are drawn in (MX-02). */
  public faderTrack(name: string): Locator {
    return this.fader(name).locator(":scope > div");
  }

  /** The filled part of a fader's track (MX-02). */
  public faderFill(name: string): Locator {
    return this.faderTrack(name).locator(":scope > div").first();
  }

  /** A sensor switch of the run-screen section by its exact name (MX-03). */
  public sensorSwitch(name: string): Locator {
    return this.page.getByRole("switch", { name, exact: true });
  }

  /** The sensor card, which is the switch itself and carries its state (MX-115). */
  public sensorBox(name: string): Locator {
    return this.sensorSwitch(name);
  }

  /** A button of the run-screen section by its exact name: a chip, a toast opener or the panel opener. */
  public runButton(name: string): Locator {
    return this.page.getByRole("button", { name, exact: true });
  }

  /** The frame in which the toast host of the gallery shows its toasts (MX-05). */
  public toastStage(): Locator {
    return this.page.getByTestId("toast-stage");
  }

  /** The panel while it is open (MX-06). */
  public panel(): Locator {
    return this.page.getByRole("dialog", { name: "Tasks", exact: true });
  }

  /** Accessible names reached by Tab, in order, until focus returns to the first. */
  public async tabNames(): Promise<readonly string[]> {
    const names: string[] = [];
    const first = await this.focusedName();
    names.push(first);
    for (let step = 0; step < 220; step += 1) {
      await this.page.keyboard.press("Tab");
      const name = await this.focusedName();
      if (name === first && names.length > 1) {
        return names;
      }
      names.push(name);
    }
    return names;
  }

  private async focusedName(): Promise<string> {
    return this.page.evaluate(() => {
      function labelText(
        active: HTMLSelectElement | HTMLInputElement | HTMLTextAreaElement,
      ): string {
        const label = active.labels?.item(0) ?? null;
        return label === null ? "" : label.textContent.trim();
      }
      function nameOf(active: HTMLElement): string {
        if (
          active instanceof HTMLSelectElement ||
          active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement
        ) {
          const text = labelText(active);
          if (text.length > 0) {
            return text;
          }
        }
        const labelled = active.getAttribute("aria-label");
        if (labelled !== null && labelled.length > 0) {
          return labelled;
        }
        return active.textContent.trim();
      }
      const active = document.activeElement;
      return active instanceof HTMLElement ? nameOf(active) : "";
    });
  }
}
