import { expect } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";

import type { MonitorL15Page } from "../pages/monitor-l15.page.js";
import type { InstructorConnection } from "./instructor-connection.js";
import type { BrowserContext, Page } from "@playwright/test";

/** A key of the energy selector and how many presses reach an energy from the one selected before. */
export interface EnergyChoice {
  readonly key: "ENERGY SELECT up" | "ENERGY SELECT down";
  readonly presses: number;
  readonly energyJ: number;
}

/**
 * From the 200 J the monitor starts with to 150 J: the first press opens the dialog at the energy
 * selected, the next two go down by 25 J each.
 */
export const DOWN_TO_150_J: EnergyChoice = { key: "ENERGY SELECT down", presses: 3, energyJ: 150 };

/** From 150 J back to 200 J, the same way up. */
export const UP_TO_200_J: EnergyChoice = { key: "ENERGY SELECT up", presses: 3, energyJ: 200 };

/** Time the charge takes to 150 J and to 200 J (L15-MAN-012), with a margin. */
const CHARGE_150_MS = 4_400;
const CHARGE_200_MS = 5_800;

/** The discharge dimming (L15-MAN-021) and a margin. */
const DISCHARGE_MS = 400;

/** Time `Energy delivered` shows (L15-MAN-021). */
const ENERGY_DELIVERED_MS = 2_500;

/** The ids of a session and the token of its instructor. */
export interface PanelAccess {
  readonly sessionId: string;
  readonly instructorToken: string;
}

/** The size of a window in CSS px. */
export interface WindowSize {
  readonly width: number;
  readonly height: number;
}

/** Opens a control panel in a new page of the context, with its clock paused right after the join. */
export async function openFrozenPanel(
  context: BrowserContext,
  access: PanelAccess,
  size: WindowSize,
): Promise<Page> {
  const page = await context.newPage();
  await page.setViewportSize(size);
  await new ControlPanelPage(page).openFrozen(access.sessionId, access.instructorToken);
  return page;
}

/** Selects an energy with the selector of the monitor and waits until the dialog shows it. */
export async function selectEnergy(device: MonitorL15Page, choice: EnergyChoice): Promise<void> {
  for (let press = 0; press < choice.presses; press += 1) {
    await device.press(choice.key);
  }
  await expect(device.menuPanel()).toContainText(`${String(choice.energyJ)} J`);
}

/**
 * Charges to the energy selected and delivers the shock, then waits until the session logged
 * `count` shocks. The screen still shows `Energy delivered`; {@link finishShock} lets it go.
 */
export async function chargeAndShock(
  device: MonitorL15Page,
  instructor: InstructorConnection,
  energyJ: 150 | 200,
  count: number,
): Promise<void> {
  await device.press("CHARGE");
  await device.advance(energyJ === 150 ? CHARGE_150_MS : CHARGE_200_MS);
  await expect(device.menuPanel()).toContainText(`${String(energyJ)}J Available`);
  await device.press("SHOCK");
  await device.advance(DISCHARGE_MS);
  await expect.poll(() => instructor.eventsOfType("defibrillate")).toHaveLength(count);
}

/** Lets `Energy delivered` go from the screen of the monitor. */
export async function finishShock(device: MonitorL15Page): Promise<void> {
  await device.advance(ENERGY_DELIVERED_MS);
  await expect(device.menuPanel()).toBeHidden();
}
