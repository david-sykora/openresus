import { RunPage } from "./run.page.js";

import type { Locator, Page } from "@playwright/test";

/**
 * The content of the scenario in the panel "Tasks": the current phase with its tasks and
 * transitions, the past phases, the extra tasks, and the mode toggle and "End scenario" in the
 * header of the panel. The phases are the cards of the strip under the run header. Names are
 * English; a Czech visual test passes the Czech ones.
 */
export class ScenarioViewPage {
  private readonly page: Page;
  private readonly run: RunPage;

  public constructor(page: Page) {
    this.page = page;
    this.run = new RunPage(page);
  }

  /** Opens the panel "Tasks" with its button in the phase strip and waits for it. */
  public async openPanel(): Promise<void> {
    await this.run.openTasks();
  }

  /** The panel "Tasks", titled "Scenario · <title>". */
  public region(): Locator {
    return this.run.tasksPanel();
  }

  /** The phase strip under the run header: one card per phase. */
  public phases(): Locator {
    return this.run.phaseStrip();
  }

  /** One card of the phase strip by its accessible name ("2. VF – cycle 2, …"). */
  public phase(name: string | RegExp): Locator {
    return this.run.phaseCard(name);
  }

  /** The card of a phase or of a group of extra tasks in the panel, by its title. */
  public card(title: string | RegExp): Locator {
    return this.region().getByRole("region", { name: title });
  }

  /** A task row, by its accessible name (the task and its state in words). */
  public row(name: string | RegExp): Locator {
    return this.region().getByRole("button", { name });
  }

  /** The check box of a row, the 30 px square. */
  public box(name: string | RegExp): Locator {
    return this.row(name).locator("span").first();
  }

  /** One of the choices of "Recording time". */
  public time(name: string | RegExp): Locator {
    return this.region().getByRole("radio", { name });
  }

  /** One choice of the mode toggle ("Automatic", "Ask"). */
  public mode(name: string | RegExp): Locator {
    return this.region().getByRole("radio", { name });
  }

  /** "End scenario" in the header of the panel. */
  public endButton(): Locator {
    return this.region().getByRole("button", {
      name: /^(End scenario|Ukončit scénář|Завершити сценарій)$/u,
    });
  }

  /** The confirm dialog of a jump to a phase. */
  public jumpDialog(): Locator {
    return this.run.jumpDialog();
  }

  /** The confirm dialog of "End scenario". */
  public endDialog(): Locator {
    return this.page.getByRole("dialog", {
      name: /^(End the scenario\?|Ukončit scénář\?|Завершити сценарій\?)$/u,
    });
  }

  /** The rows of the transitions that were cancelled or rejected; they stay marked until the phase is left. */
  public suppressedRows(): Locator {
    return this.region().locator("li[data-suppressed='true']");
  }

  /** The note button of a card, by its accessible name ("Note… VF – cycle 1"). */
  public noteButton(name: string | RegExp): Locator {
    return this.region().getByRole("button", { name });
  }
}
