import { expect } from "@playwright/test";

import { TEST_CLIENT_ID } from "../../apps/web/src/session/fixtures.test-support.js";
import { PAGE_START_MS } from "./monitor-l15.page.js";
import { pauseClockAtStart } from "./page-clock.js";

import type { Locator, Page } from "@playwright/test";

/**
 * The control panel of one session. {@link ControlPanelPage.openFrozen} pauses
 * the page clock before the join, so a baseline shows that session time and
 * does not tick. {@link ControlPanelPage.open} leaves the clock running.
 */
export class ControlPanelPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** Czech catalogue, and no stored layout, for a visual baseline. */
  public async useCzech(): Promise<void> {
    await this.page.addInitScript(() => {
      localStorage.setItem("openresus.locale", "cs");
    });
  }

  /** Ukrainian catalogue, and no stored layout, for a visual baseline. */
  public async useUkrainian(): Promise<void> {
    await this.page.addInitScript(() => {
      localStorage.setItem("openresus.locale", "uk");
    });
  }

  /**
   * Opens `/control/:sessionId#t=<token>`. The fragment is removed by the page.
   * The stored units and desk mode are cleared first. The clock keeps running so a
   * reconnect and an accessibility check can use timers.
   */
  public async open(sessionId: string, token: string): Promise<void> {
    await this.forgetLayout();
    await this.page.goto(`/control/${sessionId}#t=${token}`);
    await this.page.evaluate(async (): Promise<void> => {
      await document.fonts.ready;
    });
  }

  /**
   * Opens `/control/:sessionId/setup#t=<token>` for the session setup step.
   */
  public async openSetup(sessionId: string, token: string): Promise<void> {
    await this.forgetLayout();
    await this.page.goto(`/control/${sessionId}/setup#t=${token}`);
    await this.page.evaluate(async (): Promise<void> => {
      await document.fonts.ready;
    });
  }

  /**
   * Opens the panel with the clock paused at {@link PAGE_START_MS} plus 100 ms,
   * so a baseline shows the session time of the join and does not tick.
   */
  public async openFrozen(sessionId: string, token: string): Promise<void> {
    await pauseClockAtStart(this.page, PAGE_START_MS);
    await this.open(sessionId, token);
  }

  /**
   * Makes the dock show the session time after the join, for a panel opened with
   * {@link ControlPanelPage.openFrozen}. The dock reads the session time when it is drawn and then
   * once a second of page time. Under load it is sometimes drawn before the join has set the clock
   * offset, and a paused page clock never reads again, so it would stay at the time of the page
   * start (0:00 of CPR). It is enabled once the panel has joined; one second of page time then
   * reads the clock again. The shown time is that of the join plus one second, so a test that
   * reads the phase of the analysis row (a margin of more than a second) uses it, one that reads
   * the exact run time does not.
   */
  public async readClockAfterJoin(): Promise<void> {
    await expect(this.dock()).toHaveAttribute("data-enabled", "true");
    await this.page.clock.runFor(1000);
  }

  private async forgetLayout(): Promise<void> {
    await this.page.addInitScript(() => {
      for (const key of ["openresus.controlPanel.units.v1", "openresus.controlPanel.deskMode.v1"]) {
        localStorage.removeItem(key);
      }
    });
  }

  /**
   * Changes the language of the app in the dialog "Language" of the More menu; the page is not
   * reloaded. The names are English or Czech, whichever the page shows now.
   */
  public async chooseLanguage(language: "en" | "cs" | "uk"): Promise<void> {
    await this.more().click();
    await this.page.getByRole("menuitem", { name: /^(Language|Jazyk|Мова)$/u }).click();
    await this.page
      .getByRole("combobox", { name: /^(Language|Jazyk|Мова)$/u })
      .selectOption(language);
    await this.page.keyboard.press("Escape");
    await this.page.getByRole("dialog").waitFor({ state: "hidden" });
  }

  /** The icon button "More" of the run header (MX-71): the menu with the QR, the theme, the language and the end of the run. */
  public more(): Locator {
    return this.header().getByRole("button", { name: /^(More|Více|Ще)$/u });
  }

  /** The monitor chip of the run header: the controlled monitor with its state, or "No monitor" (MX-72). */
  public monitorChip(): Locator {
    return this.header().getByRole("button", {
      name: /^(Monitor|Монітор): |^(No monitor|Žádný monitor|Немає монітора)$/u,
    });
  }

  /** The code chip of the run header, which opens the QR dialog (MX-73). */
  public codeChip(): Locator {
    return this.header().getByRole("button", {
      name: /^(Training code|Kód tréninku|Код тренування) /u,
    });
  }

  /** The title of the run header: the scenario, or "Free run" (MX-71). */
  public title(): Locator {
    return this.header().getByRole("heading", { level: 1 });
  }

  /** The frame over the area between the header and the dock: the debriefing or the settings editor (MX-94). */
  public frame(): Locator {
    return this.page.locator('[data-region="frame"]');
  }

  /** "← Back to the run" of the frame (MX-94). */
  public backToRun(): Locator {
    return this.page.getByRole("button", {
      name: /^← (Back to the run|Zpět k běhu|Назад до прогону)$/u,
    });
  }

  /** The title of the frame, "Debriefing" or "Settings of monitor <name>" (MX-94). */
  public frameTitle(): Locator {
    return this.frame().getByRole("heading", { level: 2 });
  }

  /** Closes the dialogs and panels that are open (Escape), so the header and the frame can be used. */
  public async closeDialogs(): Promise<void> {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if ((await this.page.getByRole("dialog").count()) === 0) {
        return;
      }
      await this.page.keyboard.press("Escape");
    }
  }

  /** Opens "More › Debriefing": the debriefing in the frame, with its dock still active (MX-86, MX-94). */
  public async openDebriefing(): Promise<void> {
    await this.closeDialogs();
    await this.more().click();
    await this.page.getByRole("menuitem", { name: /^(Debriefing|Дебрифінг)$/u }).click();
    await this.frame()
      .getByRole("region", { name: /^(Debriefing|Дебрифінг)$/u })
      .waitFor({ state: "visible" });
  }

  /**
   * Brings the run screen back: closes a dialog or a panel that is open (Escape) and leaves the
   * frame with "← Back to the run" (MX-94). An editor with unsaved changes asks first, so a test
   * that has one answers the question itself.
   */
  public async showScreen(): Promise<void> {
    await this.closeDialogs();
    if ((await this.frame().count()) > 0) {
      await this.backToRun().click();
      await this.frame().waitFor({ state: "detached" });
    }
    await this.content().waitFor({ state: "visible" });
  }

  /** The dock: CPR, the time card and "+ Record an event" (MX-80). */
  public dock(): Locator {
    return this.page.getByRole("group", {
      name: /^(Run controls|Ovládání běhu|Керування прогоном)$/u,
    });
  }

  /** The run header. */
  public header(): Locator {
    return this.page.locator('[data-region="header"]');
  }

  /** The scrolling content of the run screen. */
  public content(): Locator {
    return this.page.locator('[data-region="content"]');
  }

  /** The CPR slot of the dock. Its name carries the state words. */
  public cpr(): Locator {
    return this.dock().getByRole("button", { name: /^(CPR|KPR|СЛР)(?!\p{L})/u });
  }

  /** The run side of the time card: the label, the run time and the start, pause or resume button (MX-81). */
  public timer(): Locator {
    return this.page.getByRole("group", { name: /^(Run time|Čas běhu|Час прогону)$/u });
  }

  /** The start, pause or resume button of the time card (MX-81). */
  public timerButton(name: RegExp): Locator {
    return this.timer().getByRole("button", { name });
  }

  /** The analysis tile of the time card (MX-81); its `data-phase` is `off`, `counting`, `warn` or `due`. */
  public analysis(): Locator {
    return this.dock().getByRole("button", {
      name: /^(Record a rhythm analysis|Zaznamenat analýzu rytmu|Записати аналіз ритму)/u,
    });
  }

  /** The time card: the analysis tile, a hairline and the run side (MX-81); one card from 700 px. */
  public timeCard(): Locator {
    return this.dock()
      .locator("[data-state]")
      .filter({ has: this.page.locator("[data-phase]") });
  }

  /** The bar of the ended run under the strip, with "Open debriefing" (MX-83). */
  public endedBar(): Locator {
    return this.page.locator("[data-kind='ended']");
  }

  /** The bar of the lost connection under the strip (MX-85). */
  public offlineBar(): Locator {
    return this.page.locator("[data-kind='offline']");
  }

  /** The toast of a refused command, a danger alert (MX-84). */
  public toast(): Locator {
    return this.page.getByRole("alert");
  }
}

/**
 * Pins the device tab's client id before navigation, so the instance id in the
 * pane title does not depend on `crypto.randomUUID`.
 */
export async function pinDeviceClient(page: Page): Promise<void> {
  await page.addInitScript((clientId: string) => {
    sessionStorage.setItem("openresus.clientId", clientId);
  }, TEST_CLIENT_ID);
}
