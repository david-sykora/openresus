import { InstructorCommandSchema } from "@openresus/protocol";

import { expect } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";

import type { MonitorL15Page } from "../pages/monitor-l15.page.js";
import type { InstructorConnection } from "./instructor-connection.js";
import type { ServerControl } from "./server-control.js";
import type { Page } from "@playwright/test";

/** Time the charge to 200 J takes (L15-MAN-012), the discharge dimming (L15-MAN-021) and a margin. */
const CHARGE_200_MS = 5_700;
const DISCHARGE_MS = 300;
const ENERGY_DELIVERED_MS = 2_500;
const SETTLE_MS = 100;

/** The longest step the three clocks are moved in. */
const STEP_MS = 5_000;

/** The pages and connections of one run of the full-run journeys. */
export interface FullRunParts {
  /** Opens a control panel page whose clock is paused right after its join. */
  readonly openPanel: () => Promise<Page>;
  readonly device: MonitorL15Page;
  readonly instructor: InstructorConnection;
  readonly serverControl: ServerControl;
}

/**
 * The steps of a whole run, shared by the full-run journeys. The session, the control
 * panel page and the device page move by the same amount, so session time is a function of the
 * steps of the test and nothing else (TE-03, TE-12).
 */
export class FullRunSteps {
  private readonly parts: FullRunParts;
  private page: Page | undefined;

  public constructor(parts: FullRunParts) {
    this.parts = parts;
  }

  /**
   * A control panel page that knows the session time now. Its clock is paused, so nothing moves
   * it and no time synchronisation can put it off; after the session moved on, the steps that
   * depend on the time open a fresh page instead of moving the clock of the old one.
   */
  public async freshPanel(): Promise<Page> {
    await this.page?.close();
    this.page = await this.parts.openPanel();
    return this.page;
  }

  private get sheet(): EventSheetPage {
    return new EventSheetPage(this.current());
  }

  private current(): Page {
    if (this.page === undefined) {
      throw new Error("No control panel page is open yet.");
    }
    return this.page;
  }

  /**
   * Moves the session and the device page by the same time. The device page moves in steps, so a
   * time synchronisation that falls into a step cannot measure the whole step as travel time.
   */
  public async advance(ms: number): Promise<void> {
    await this.parts.serverControl.advanceClock(ms);
    for (let done = 0; done < ms; done += STEP_MS) {
      await this.parts.device.advance(Math.min(STEP_MS, ms - done));
    }
  }

  /**
   * Moves the session alone, for a long wait after the last shock: nothing is done on the monitor
   * any more, and minutes of its screen would take minutes of the test.
   */
  private async waitWithoutDevice(ms: number): Promise<void> {
    await this.parts.serverControl.advanceClock(ms);
  }

  /** Pads on, VF coarse: the patient the shocks are for. */
  public async shockablePatient(): Promise<void> {
    const { instructor, device } = this.parts;
    await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
    await instructor.command(
      InstructorCommandSchema.parse({ type: "setRhythm", rhythmId: "vf-coarse" }),
    );
    await expect(device.energyBolt()).toBeVisible();
    await device.press("ENERGY SELECT down");
    await expect(device.menuPanel()).toContainText("200 J");
  }

  /** CPR on with the switch of the bottom bar. */
  public async cprOn(): Promise<void> {
    await new ControlPanelPage(await this.freshPanel()).cpr().click();
    await expect.poll(() => this.parts.instructor.eventsOfType("setFlags")).toHaveLength(1);
  }

  /** Charges to 200 J and delivers the shock; waits until `number` shocks are in the log. */
  public async shock(number: number): Promise<void> {
    const { device, instructor } = this.parts;
    await device.press("CHARGE");
    await this.advance(CHARGE_200_MS + SETTLE_MS);
    await expect(device.menuPanel()).toContainText("200J Available");
    await device.press("SHOCK");
    await this.advance(DISCHARGE_MS + SETTLE_MS);
    await expect.poll(() => instructor.eventsOfType("defibrillate")).toHaveLength(number);
    await this.advance(ENERGY_DELIVERED_MS);
    await expect(device.menuPanel()).toBeHidden();
  }

  /** Records a dose with the event sheet, `offset` before now ("−10 s", "−30 s"). */
  public async drug(offset: string, dose: string): Promise<void> {
    await this.freshPanel();
    await this.sheet.open();
    await this.sheet.time(offset).click();
    await this.sheet.dose(dose).click();
    await expect(this.sheet.dialog()).toBeHidden();
  }

  /** The ROSC preset of the patient and the ROSC entry of the event sheet. */
  public async rosc(): Promise<void> {
    await this.parts.instructor.command(
      InstructorCommandSchema.parse({ type: "applyPreset", presetId: "rosc", transitionMs: 0 }),
    );
    await this.freshPanel();
    await this.sheet.open();
    await this.sheet.tile("ROSC").click();
    await expect(this.sheet.dialog()).toBeHidden();
  }

  /** "More ☰" > "End run" > "End". */
  public async endRun(): Promise<void> {
    const page = await this.freshPanel();
    await page.getByRole("button", { name: /More|Více/u }).click();
    await page.getByRole("menuitem", { name: /End run|Ukončit běh/u }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^(End|Ukončit)$/u })
      .click();
    await expect.poll(() => this.parts.instructor.eventsOfType("endRun")).toHaveLength(1);
  }

  /** The page of the last step, for the debrief. */
  public panelPage(): Page {
    return this.current();
  }

  /**
   * The core steps of a run after the start: patient, CPR, three shocks, the drugs after the third
   * one recorded with offsets, a second adrenaline more than three minutes later, ROSC and the end
   * of the run.
   */
  public async coreRun(): Promise<void> {
    await this.advance(30_000);
    await this.shockablePatient();
    await this.cprOn();
    await this.advance(20_000);
    await this.shock(1);
    await this.advance(40_000);
    await this.shock(2);
    await this.advance(40_000);
    await this.shock(3);
    await this.advance(10_000);
    await this.drug("−10 s", "Adrenaline 1 mg");
    await this.advance(30_000);
    await this.drug("−30 s", "Amiodarone 300 mg");
    await this.waitWithoutDevice(160_000);
    await this.drug("−10 s", "Adrenaline 1 mg");
    await this.advance(20_000);
    await this.rosc();
    await this.advance(20_000);
    await this.endRun();
  }
}
