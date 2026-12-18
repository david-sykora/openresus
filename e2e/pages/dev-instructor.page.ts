import { expect } from "@playwright/test";

import type { InstructorConnection } from "../support/instructor-connection.js";
import type { Locator, Page } from "@playwright/test";

/**
 * Page object of the developer instructor page `/dev/instructor/:sessionId#t=<token>`.
 * Its page clock runs: the page only talks to the session, no device is on it.
 */
export class DevInstructorPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** Opens the page with the session and the token in the URL fragment and waits for the join. */
  public async open(sessionId: string, token: string): Promise<void> {
    await this.page.goto(`/dev/instructor/${sessionId}#t=${token}`);
    await this.page.getByText(`Connected to training ${sessionId}`).waitFor();
  }

  /** A button by its text. */
  public button(name: string): Locator {
    return this.page.getByRole("button", { name, exact: true });
  }

  /** The rhythm list. */
  public rhythmList(): Locator {
    return this.page.getByRole("combobox", { name: "Rhythm" });
  }

  /** The preset list. */
  public presetList(): Locator {
    return this.page.getByRole("combobox", { name: "Preset" });
  }

  /** The list of the next analysis decision (`auto`, `shock`, `noShock`). */
  public decisionList(): Locator {
    return this.page.getByRole("combobox", { name: "Decision" });
  }

  /** The device selector entry of the session, with its connection state. */
  public deviceOption(state: "connected" | "disconnected"): Locator {
    return this.page.getByRole("option").filter({ hasText: `(${state})` });
  }

  /** The line that tells what the session answered to the last command. */
  public result(name: string): Locator {
    return this.page.getByText(name, { exact: true });
  }

  /**
   * Clicks a button and waits until the session accepted the command, so the
   * test can then let the server tick.
   */
  public async send(name: string, commandType: string): Promise<void> {
    await this.button(name).click();
    await this.result(`Command sent: ${commandType}`).waitFor();
  }

  /**
   * Clicks a button and waits until the session logged the command, which the
   * test sees on its own instructor connection. Unlike {@link send} this also
   * works when the same command is sent twice in a row (the line of the last
   * answer would not change), so the test can then let the server tick.
   */
  public async sendLogged(name: string, log: InstructorConnection): Promise<void> {
    const before = log.events().length;
    await this.button(name).click();
    await expect.poll(() => log.events().length).toBeGreaterThan(before);
  }
}
