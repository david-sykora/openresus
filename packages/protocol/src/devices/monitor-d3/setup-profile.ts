import { z } from "zod";

import { AlarmsSetupSchema } from "./setup-alarms.js";
import {
  Co2SetupSchema,
  DisplaySetupSchema,
  EcgSetupSchema,
  GeneralSetupSchema,
  NibpSetupSchema,
  SimulationSetupSchema,
  SoundsSetupSchema,
  Spo2SetupSchema,
} from "./setup-groups.js";
import {
  AedSetupSchema,
  CprSetupSchema,
  ManualSetupSchema,
  PacerSetupSchema,
} from "./setup-therapy.js";

/**
 * The setup profile of MonitorD3 (03-power-and-setup, "Setup profile", D3-SET-005): one field for
 * every row of the configuration tables, grouped as in those tables and in this order. Units are
 * part of the field names, choices are closed unions and unknown fields are rejected at every
 * level (D3-SET-009).
 */
export const SetupProfileSchema = z.strictObject({
  general: GeneralSetupSchema,
  display: DisplaySetupSchema,
  ecg: EcgSetupSchema,
  spo2: Spo2SetupSchema,
  nibp: NibpSetupSchema,
  co2: Co2SetupSchema,
  alarms: AlarmsSetupSchema,
  sounds: SoundsSetupSchema,
  manual: ManualSetupSchema,
  aed: AedSetupSchema,
  pacer: PacerSetupSchema,
  cpr: CprSetupSchema,
  simulation: SimulationSetupSchema,
});

/** A setup profile of MonitorD3. */
export type SetupProfile = z.infer<typeof SetupProfileSchema>;
