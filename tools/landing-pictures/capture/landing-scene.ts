import { InstructorCommandSchema } from "@openresus/protocol";
import type { CreateSessionResponse } from "@openresus/protocol";

import { InstructorConnection } from "../../../e2e/support/instructor-connection.js";

import type { ServerControl } from "../../../e2e/support/server-control.js";

/** The setup profile of the MonitorL15 pictures: channel 2 is the SpO2 pleth, channel 3 the CO2 (L15-SET-201). */
export const L15_PROFILE = "als-training";

/** One session the pictures are made from. */
export interface LandingScene {
  readonly session: CreateSessionResponse;
  readonly instructor: InstructorConnection;
  readonly serverControl: ServerControl;
}

/** Creates a session that allows the five monitor models and connects the instructor. */
export async function createScene(serverControl: ServerControl): Promise<LandingScene> {
  const session = await serverControl.createSession([
    "monitor-l15",
    "monitor-c3",
    "monitor-b8",
    "monitor-d3",
    "monitor-g1",
  ]);
  const instructor = await InstructorConnection.join(session, serverControl);
  return { session, instructor, serverControl };
}

/** Chooses the default setup profile of MonitorL15, as the setup page shows it. */
export async function prepareProfile(scene: LandingScene): Promise<void> {
  await scene.instructor.command(
    InstructorCommandSchema.parse({
      type: "setDefaultSetupProfile",
      deviceId: "monitor-l15",
      profileId: L15_PROFILE,
    }),
  );
}

/** Chooses the default setup profile of MonitorL15 and the scenario, as the setup page shows them. */
export async function prepareSetup(scene: LandingScene, scenarioId: string): Promise<void> {
  await prepareProfile(scene);
  await scene.instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId }),
  );
}

/**
 * Attaches the ECG cable (5 wire), the SpO2 probe, the CO2 line and the pads. The rhythm and the
 * values stay those of the scenario: nothing here sets a rhythm.
 */
export async function attachSensors(instructor: InstructorConnection): Promise<void> {
  await instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set: "limb5", off: [] },
  });
  await instructor.command({ type: "setAttachment", attachment: "spo2Probe", value: true });
  await instructor.command({ type: "setAttachment", attachment: "co2Line", value: true });
  await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
}
