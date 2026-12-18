import { DEFAULT_ECG_PATHOLOGY_STAGE } from "@openresus/protocol";
import type { EcgPathology, EcgPathologyPresetId } from "@openresus/protocol";

import { expect } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { PATIENT_TICK_MS } from "./instructor-connection.js";
import { PANEL_VIEWPORT } from "./monitor-c3-journey-steps.js";

import type { InstructorConnection } from "./instructor-connection.js";
import type { ServerControl } from "./server-control.js";
import type { Page } from "@playwright/test";

/** What a journey needs of a session to drive the control panel: the identity of the panel and the instructor who reads the patient. */
export interface PanelSession {
  readonly sessionId: string;
  readonly instructorToken: string;
  readonly instructor: InstructorConnection;
}

/** A pathology preset as the control panel names it: the option of the select "Pattern". */
export interface IschemiaChoice {
  /** The label of the option, for example `STEMI inferior – RCA`. */
  readonly pattern: string;
  /** The preset id the server holds after the choice. */
  readonly presetId: EcgPathologyPresetId;
}

/** The anterior STEMI of the proximal LAD, stage acute, default ST (4.5 mm in V3). */
export const PROXIMAL_LAD: IschemiaChoice = {
  pattern: "STEMI anterior – proximal LAD",
  presetId: "stemiProximalLad",
};

/** The inferior STEMI of the right coronary artery, stage acute, default ST (2.0 mm in III). */
export const INFERIOR_RCA: IschemiaChoice = {
  pattern: "STEMI inferior – RCA",
  presetId: "stemiInferiorRca",
};

/** Lets the server tick once and reads the ECG pathology it has published. */
async function tickedPathology(
  serverControl: ServerControl,
  session: PanelSession,
): Promise<Partial<EcgPathology>> {
  await serverControl.advanceClock(PATIENT_TICK_MS);
  return session.instructor.snapshot()?.ecgPathology ?? {};
}

/**
 * Opens the control panel on `page` at the compact size and the run screen, opens "Advanced" with the
 * block "Myocardial ischemia", chooses the preset and the stage `Acute`, and waits until the server has
 * published the choice (IC-02, IC-04, MX-32). The ST value stays at the default of the preset.
 * "Advanced" is left open; the page object it returns finds the block for further steps.
 */
export async function chooseIschemia(
  page: Page,
  session: PanelSession,
  serverControl: ServerControl,
  choice: IschemiaChoice,
): Promise<PatientTabPage> {
  await page.setViewportSize(PANEL_VIEWPORT);
  await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await patient.showScreen();
  await expect(patient.perfusionYes()).toBeVisible();
  await patient.openAdvanced();
  await patient.ischemiaPattern().selectOption({ label: choice.pattern });
  // The stage select and the ST value show when the server has published the preset.
  await expect
    .poll(() => tickedPathology(serverControl, session))
    .toMatchObject({ preset: choice.presetId, stage: DEFAULT_ECG_PATHOLOGY_STAGE });
  await patient.ischemiaStage().selectOption({ label: "Acute" });
  await expect(patient.ischemiaStage()).toHaveValue(DEFAULT_ECG_PATHOLOGY_STAGE);
  return patient;
}
