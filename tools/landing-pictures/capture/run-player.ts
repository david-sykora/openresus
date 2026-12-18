import { InstructorCommandSchema } from "@openresus/protocol";

import { expect } from "../../../e2e/fixtures/test.js";
import { PATIENT_TICK_MS } from "../../../e2e/support/instructor-connection.js";
import {
  DOWN_TO_150_J,
  UP_TO_200_J,
  chargeAndShock,
  finishShock,
  selectEnergy,
} from "../../../e2e/support/scenario-steps.js";
import { LandingPicturesError } from "../src/landing-pictures-error.js";
import { plannedCommand } from "../src/planned-command.js";
import { RUN_PLAN } from "../src/run-plan.js";

import type { PairedMonitorL15Page } from "../../../e2e/pages/paired-monitor-l15.page.js";
import type { InstructorConnection } from "../../../e2e/support/instructor-connection.js";
import type { PlannedAction, PlannedEnergyJ, PlannedStep, RunTimeMs } from "../src/run-plan.js";
import type { Page } from "@playwright/test";

/** Time the charge takes to 150 J and to 200 J (L15-MAN-012) with a margin, as `scenario-steps` has it. */
function chargeMs(energyJ: PlannedEnergyJ): number {
  return energyJ === 150 ? 4_400 : 5_800;
}

/** The discharge dimming and the time `Energy delivered` shows after it. */
const AFTER_SHOCK_MS = 400 + 2_500;

/** What the player needs: the instructor, the paired MonitorL15 and its page. */
export interface RunPlayerParts {
  readonly instructor: InstructorConnection;
  readonly device: PairedMonitorL15Page;
  readonly devicePage: Page;
}

/**
 * Plays the plan of the run on a live session: the instructor's commands go to the server,
 * the shocks are made on the connected MonitorL15 (charge and shock buttons), and
 * the clock of the session and of the device moves together. `now` is the time of the run; a step
 * runs when the clock stands at its time.
 */
export class RunPlayer {
  private readonly parts: RunPlayerParts;
  private nowMs: RunTimeMs = 0;
  private next = 0;
  private energyJ: PlannedEnergyJ = 200;
  private shocks = 0;

  public constructor(parts: RunPlayerParts) {
    this.parts = parts;
  }

  /** Plays every step up to `untilMs` and then moves the clock to `untilMs`. */
  public async playUntil(untilMs: RunTimeMs): Promise<void> {
    while (this.next < RUN_PLAN.length) {
      const step = RUN_PLAN[this.next];
      if (step === undefined || step.atMs > untilMs) {
        break;
      }
      this.next += 1;
      await this.play(step);
    }
    await this.moveTo(untilMs);
  }

  private async play(step: PlannedStep): Promise<void> {
    const lead = step.action.kind === "shock" ? chargeMs(step.action.energyJ) : 0;
    // A shock starts early: the charge runs on the clock, and the shock itself is made at its time.
    await this.moveTo(step.atMs - lead);
    await this.perform(step.action);
  }

  /** Moves the clock of the session and of the device to `targetMs`, which must not be in the past. */
  private async moveTo(targetMs: RunTimeMs): Promise<void> {
    const gap = targetMs - this.nowMs;
    if (gap < 0) {
      throw new LandingPicturesError(
        `The plan asks for ${String(targetMs)} ms, the run stands at ${String(this.nowMs)} ms.`,
      );
    }
    if (gap > 0 && this.shockAhead()) {
      // Slice by slice while a shock is still to come: the device measures its offset to session time
      // on the way, and a jump over minutes would let it lead the session clock (`PairedMonitorL15Page`).
      await this.parts.device.advance(gap);
    } else if (gap > 0) {
      // No shock is left, nothing is made on the monitor any more: the clock jumps.
      await this.parts.device.jump(gap);
    }
    this.nowMs = targetMs;
  }

  private shockAhead(): boolean {
    return RUN_PLAN.slice(this.next).some((step) => step.action.kind === "shock");
  }

  /** Sends a command; the server's patient tick that follows moves the device clock along. */
  private async command(input: unknown): Promise<void> {
    await this.parts.instructor.command(InstructorCommandSchema.parse(input));
    await this.parts.devicePage.clock.runFor(PATIENT_TICK_MS);
    this.nowMs += PATIENT_TICK_MS;
  }

  private async perform(action: PlannedAction): Promise<void> {
    if (action.kind === "shock") {
      return this.shock(action.energyJ);
    }
    return this.command(plannedCommand(action));
  }

  /** A real shock from the monitor: the energy is selected, the monitor charges and the shock is delivered. */
  private async shock(energyJ: PlannedEnergyJ): Promise<void> {
    const { device, instructor } = this.parts;
    if (energyJ !== this.energyJ) {
      await selectEnergy(device, energyJ === 150 ? DOWN_TO_150_J : UP_TO_200_J);
      this.energyJ = energyJ;
    }
    this.shocks += 1;
    await chargeAndShock(device, instructor, energyJ, this.shocks);
    await finishShock(device);
    this.nowMs += chargeMs(energyJ) + AFTER_SHOCK_MS;
    await expect(device.menuPanel()).toBeHidden();
  }
}
