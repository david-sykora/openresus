import { expect } from "@playwright/test";

import type { Locator, Page } from "@playwright/test";

/** Which full-page notice of the control panel to open (RS-03). */
export type NoticeKind = "connecting" | "refused" | "missing" | "ended";

/** The `#t=` fragment of the address that shows `kind`: no token for the missing link, a wrong one for refused. */
function fragmentOf(kind: NoticeKind, token: string): string {
  switch (kind) {
    case "missing":
      return "";
    case "refused":
      return `#t=${UNKNOWN_TOKEN}`;
    case "connecting":
    case "ended":
      return `#t=${token}`;
    default: {
      const unexpected: never = kind;
      return unexpected;
    }
  }
}

/** The session a notice is opened for. */
export interface NoticeSession {
  readonly sessionId: string;
  readonly token: string;
}

/** A control token of the right length that the session does not know. */
const UNKNOWN_TOKEN = "A".repeat(43);

/**
 * The scenario on the run screen of the control panel: the phase strip under the header with the
 * button "Tasks m/n", the bar under it, the panel "Tasks" and the jump dialog. There is no right
 * column (MX-24).
 */
export class RunPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** The phase strip under the header: a list of one card (button) per phase. */
  public phaseStrip(): Locator {
    return this.page.getByRole("list", {
      name: /^(Scenario progress|Průběh scénáře|Перебіг сценарію)$/u,
    });
  }

  /** One card of the phase strip by its accessible name ("2. VF – cycle 2, ..."). */
  public phaseCard(name: string | RegExp): Locator {
    return this.phaseStrip().getByRole("button", { name });
  }

  /** The current card of the phase strip. */
  public currentPhase(): Locator {
    return this.phaseStrip().locator("[aria-current='step']");
  }

  /** "Tasks m/n", the first item of the strip; the numbers are missing after the scenario ended. */
  public tasksButton(): Locator {
    return this.page.getByRole("button", {
      name: /^(Tasks|Úkoly|Завдання)(?: \d|$)/u,
    });
  }

  /** The panel "Tasks", titled "Scenario · <title>". */
  public tasksPanel(): Locator {
    return this.page.getByRole("dialog", { name: /^(Scenario|Scénář|Сценарій) · / });
  }

  /** Opens the panel "Tasks" with its button. */
  public async openTasks(): Promise<void> {
    await this.tasksButton().click();
    await this.tasksPanel().waitFor({ state: "visible" });
  }

  /** Closes the panel "Tasks" with its × button. */
  public async closeTasks(): Promise<void> {
    await this.tasksPanel()
      .getByRole("button", { name: /^(Close|Zavřít|Закрити)$/u })
      .click();
    await this.tasksPanel().waitFor({ state: "hidden" });
  }

  /** The confirm dialog of a jump to a phase. */
  public jumpDialog(): Locator {
    return this.page.getByRole("dialog", { name: /^(Go to the phase|Přejít do fáze) / });
  }

  /** The description of the current phase in the panel (its tooltip holds the whole text). */
  public description(): Locator {
    return this.tasksPanel().locator("p[title]");
  }

  /** A button of the panel "Tasks" by its accessible name (a task row, a transition row, "End scenario"). */
  public panelButton(name: string | RegExp): Locator {
    return this.tasksPanel().getByRole("button", { name });
  }

  /** The bar under the strip for a pending automatic transition or a proposal. */
  public transitionBar(): Locator {
    return this.page.locator("[data-kind='pending'], [data-kind='proposal']");
  }

  /** The bar under the strip after a change of the patient by hand. */
  public overrideBar(): Locator {
    return this.page.locator("[data-kind='override']");
  }

  /** The rows of the transitions that were cancelled or rejected; they stay marked until the phase is left. */
  public suppressedRows(): Locator {
    return this.tasksPanel().locator("li[data-suppressed='true']");
  }
}

/**
 * The full-page notices of the control panel (RS-03): connecting, refused, missing link and ended.
 */
export class NoticeScreen {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /**
   * Opens the control address that shows `kind`. `connecting` holds back the realtime connection,
   * so the page stays on the spinner. `ended` joins the running session first and then calls
   * `endSession`, because a join of an ended session is refused.
   */
  public async open(
    kind: NoticeKind,
    session: NoticeSession,
    endSession: () => Promise<void>,
  ): Promise<void> {
    if (kind === "connecting") {
      await this.page.route("**/socket.io/**", () => undefined);
    }
    await this.page.goto(`/control/${session.sessionId}${fragmentOf(kind, session.token)}`);
    await this.page.evaluate(async (): Promise<void> => {
      await document.fonts.ready;
    });
    if (kind === "ended") {
      await this.page.getByRole("group", { name: /^(Run time|Čas běhu|Час прогону)$/u }).waitFor();
      await endSession();
    }
    // The refused page can show the spinner for a moment first: wait for the page of `kind`.
    await expect(this.root()).toHaveAttribute("data-kind", kind);
  }

  /** The notice page itself. */
  public root(): Locator {
    return this.page.locator("main[data-kind]");
  }

  /** The title of the notice. */
  public title(): Locator {
    return this.root().getByRole("heading", { level: 1 });
  }

  /** The link "Back to the start" (absent while connecting). */
  public home(): Locator {
    return this.root().getByRole("link", {
      name: /^(Back to the start|Zpět na začátek|Назад на початок)$/u,
    });
  }
}
