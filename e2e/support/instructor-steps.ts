import { expect } from "@playwright/test";

import { PATIENT_TICK_MS } from "./instructor-connection.js";

import type { DevInstructorPage } from "../pages/dev-instructor.page.js";
import type { InstructorConnection } from "./instructor-connection.js";
import type { ServerControl } from "./server-control.js";

/** What the next shock advisory analysis may be told to decide (the choices of the dev instructor page). */
export type DecisionChoice = "auto" | "shock" | "noShock";

/**
 * The steps of an instructor on the developer instructor page. Every step
 * clicks the real controls of the page, waits until the session logged the
 * command and then lets the server tick once, so that the changed patient or
 * condition has reached the device when the step returns.
 */
export class InstructorSteps {
  private readonly panel: DevInstructorPage;
  private readonly log: InstructorConnection;
  private readonly control: ServerControl;

  public constructor(panel: DevInstructorPage, log: InstructorConnection, control: ServerControl) {
    this.panel = panel;
    this.log = log;
    this.control = control;
  }

  /** Puts the therapy pads on the patient and waits until the page shows them as attached. */
  public async attachPads(): Promise<void> {
    await this.click("Attach Therapy pads");
    await expect(this.panel.button("Detach Therapy pads")).toBeVisible();
  }

  /** Sets a rhythm from the list of the page. */
  public async setRhythm(rhythmId: string): Promise<void> {
    await this.panel.rhythmList().selectOption(rhythmId);
    await this.click("Set rhythm");
  }

  /** Tells the next shock advisory analysis what to decide. */
  public async setNextDecision(choice: DecisionChoice): Promise<void> {
    await this.panel.decisionList().selectOption(choice);
    await this.click("Set decision");
  }

  /** Connects the therapy cable of the device again, or makes it faulty. */
  public async setCable(connected: boolean): Promise<void> {
    await this.click(connected ? "Connect therapy cable" : "Make therapy cable faulty");
  }

  private async click(name: string): Promise<void> {
    await this.panel.sendLogged(name, this.log);
    await this.control.advanceClock(PATIENT_TICK_MS);
  }
}
