import {
  DEFAULT_ECG_PATHOLOGY_STAGE,
  ECG_PATHOLOGY_PRESETS,
  InstructorCommandSchema,
  RhythmIdSchema,
} from "@openresus/protocol";
import type { EcgPathologyValue, ElectrodeId } from "@openresus/protocol";

import { expect } from "../fixtures/test.js";
import { SINUS_RATE_BPM } from "./monitoring-setup.js";

import type { MonitorL15Page } from "../pages/monitor-l15.page.js";
import type { TwelveLeadPage } from "../pages/twelve-lead.page.js";
import type { InstructorConnection } from "./instructor-connection.js";

/** Time after the cable is attached until the device shows the heart rate (`HR_FIRST_DELAY_MS`, 3 s, plus a margin), in page milliseconds. */
export const HR_SHOWN_MS = 4_000;

/** Time from the press of 12-LEAD to the opening of the age prompt (L15-L12-003), in page milliseconds. */
export const PROMPT_OPEN_MS = 1_000;

/** A margin that lets the fade of a prompt end (0.3 s) and a state change settle, in page milliseconds. */
export const SETTLE_MS = 400;

/** The acquisition (L15-L12-004), in page milliseconds. */
export const ACQUIRE_MS = 11_000;

/** `Analyzing 12-Lead` (L15-L12-004), in page milliseconds. */
export const ANALYZE_MS = 1_200;

/** From the end of the analysis to the opening of the view with Auto Print on (L15-L12-007), in page milliseconds. */
export const VIEW_OPENS_MS = 1_000;

/** The timeout of a prompt (L15-L12-003), in page milliseconds. */
export const PROMPT_TIMEOUT_MS = 30_000;

/** Sinus rhythm at `rateBpm` and the ECG cable `set` with the electrodes in `off` off: the patient of the MonitorC3 12-lead ECG baselines. */
export async function attachSinusOnCable(
  instructor: InstructorConnection,
  rateBpm: number,
  set: "none" | "limb3" | "limb5" | "twelveLead" = "twelveLead",
  off: readonly ElectrodeId[] = [],
): Promise<void> {
  await instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("sinus"),
    rateBpm,
  });
  await setCable(instructor, set, off);
}

/** Connects another ECG cable (or none) with the electrodes in `off` off. */
export async function setCable(
  instructor: InstructorConnection,
  set: "none" | "limb3" | "limb5" | "twelveLead",
  off: readonly ElectrodeId[] = [],
): Promise<void> {
  await instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set, off: [...off] },
  });
}

/** The patient flags that are noise during the acquisition (L15-L12-005): motion and electrical noise. */
export interface NoiseFlags {
  readonly motion?: boolean;
  readonly ecgNoise?: boolean;
}

/** Sets the patient flags that are noise during the acquisition. */
export async function setNoiseFlags(
  instructor: InstructorConnection,
  flags: NoiseFlags,
): Promise<void> {
  await instructor.command({ type: "setFlags", flags });
}

/**
 * Boots the device with sinus rhythm at `rateBpm` (80 by default) on the 12-lead cable and lets it show
 * the heart rate, so it has applied the patient.
 */
export async function bootOnTwelveLeadCable(
  device: MonitorL15Page,
  instructor: InstructorConnection,
  rateBpm: number = SINUS_RATE_BPM,
): Promise<void> {
  await device.boot();
  await attachSinusOnCable(instructor, rateBpm, "twelveLead");
  await device.advance(HR_SHOWN_MS);
  await expect(device.area("hr")).toContainText(String(rateBpm));
}

/** The words of the sex prompt, in the order the dial shows them: the first detent shows `Female`, the second `Male` (L15-L12-003). */
export type PromptSex = "Female" | "Male";

/**
 * Presses 12-LEAD, lets the age prompt open and fade in, turns it to `age` (the first detent shows 50),
 * accepts it, turns the sex prompt to `sex` and accepts it. The acquisition runs afterwards.
 */
export async function enterAgeAndSex(
  device: MonitorL15Page,
  age: number,
  sex: PromptSex,
): Promise<void> {
  await device.press("12-LEAD");
  await device.advance(PROMPT_OPEN_MS + SETTLE_MS);
  await expect(device.menuPanel()).toContainText("Enter Patient Age");
  await device.turnDial(age - 50 + 1);
  await expect(device.twelveLeadPromptValue()).toHaveText(String(age));
  await device.pressDial();
  // The age prompt fades out while the sex prompt fades in: two panels until the fade is over (0.3 s).
  await device.advance(SETTLE_MS);
  await expect(device.menuPanel()).toContainText("Indicate Patient Sex");
  await device.turnDial(sex === "Female" ? 1 : 2);
  await expect(device.twelveLeadPromptValue()).toHaveText(sex);
  await device.pressDial();
  // The sex prompt fades out over 0.3 s; the acquisition runs on.
  await device.advance(SETTLE_MS);
}

/** {@link enterAgeAndSex} with `Female`. */
export async function enterAgeAndFemale(device: MonitorL15Page, age: number): Promise<void> {
  await enterAgeAndSex(device, age, "Female");
}

/**
 * Presses 12-LEAD, lets the age prompt open and fade in and presses the dial on `---` twice: both
 * prompts take their defaults, age 50 and male, marked as defaults (L15-L12-003). The acquisition runs afterwards.
 */
export async function acceptDefaultPrompts(device: MonitorL15Page): Promise<void> {
  await device.press("12-LEAD");
  await device.advance(PROMPT_OPEN_MS + SETTLE_MS);
  await expect(device.menuPanel()).toContainText("Enter Patient Age");
  await device.pressDial();
  await device.advance(SETTLE_MS);
  await expect(device.menuPanel()).toContainText("Indicate Patient Sex");
  await device.pressDial();
  await device.advance(SETTLE_MS);
}

/** The anterior STEMI of the proximal LAD at the ST value the card starts with, stage acute (IC-02, IC-04). */
export const PROXIMAL_LAD_ACUTE: EcgPathologyValue = {
  preset: "stemiProximalLad",
  stMm: ECG_PATHOLOGY_PRESETS.stemiProximalLad.st.defaultMm,
  stage: DEFAULT_ECG_PATHOLOGY_STAGE,
};

/** The lateral NSTE preset at the ST depression the card starts with; an NSTE preset has no stage (IC-02, IC-04). */
export const NSTE_LATERAL: EcgPathologyValue = {
  preset: "nsteLateral",
  stMm: ECG_PATHOLOGY_PRESETS.nsteLateral.st.defaultMm,
  stage: null,
};

/** Sets the ECG pathology of the patient, as the card does. */
export async function setPathology(
  instructor: InstructorConnection,
  value: EcgPathologyValue,
): Promise<void> {
  await instructor.command(InstructorCommandSchema.parse({ type: "setEcgPathology", ...value }));
}

/** Lets a running acquisition end, the analysis end and the view open (Auto Print on), from the start of `Acquiring 12-Lead`. */
export async function waitForView(device: MonitorL15Page, view: TwelveLeadPage): Promise<void> {
  await device.advance(ACQUIRE_MS);
  await expect(device.messageArea()).toContainText("Analyzing 12-Lead");
  await device.advance(ANALYZE_MS);
  await device.advance(VIEW_OPENS_MS);
  await expect(view.sheet()).toBeVisible();
}
