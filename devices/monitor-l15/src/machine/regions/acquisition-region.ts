import { and, not } from "xstate";

import { machineSetup } from "../machine-setup.js";
import { TWELVE_LEAD_MESSAGE_MS } from "../twelve-lead-constants.js";
import {
  noDialogNoDischarge,
  promptStopKeys,
  stopKeys,
  stopsWhenCableLost,
} from "./twelve-lead-stop-rows.js";

/** The IDs of the states of the region that the transitions of other states aim at. */
const SEX = "#monitorL15.on.acquisition.sex";
const ACQUIRING = "#monitorL15.on.acquisition.acquiring";

/**
 * The 12-lead is available in Manual mode and in advisory monitoring, not in the AED protocol and
 * not under a dialog of the Manual access, which are `aed.*` states (AQ18, L15-L12-001, TH052, TH053),
 * and not during the discharge display, where no control acts (OQ-374).
 */
const keyActs = and([not("aedProtocolState"), noDialogNoDischarge]);

/** AQ01: `12-Lead ECG Unavailable` for 3 s instead of the 12-lead (OQ-191). */
const showsUnavailable = machineSetup.raise({
  type: "msg.add",
  key: "twelveLeadUnavailable",
  durationMs: TWELVE_LEAD_MESSAGE_MS,
});

/** AQ02: `Connect Chest Leads` for 3 s instead of the 12-lead (OQ-191). */
const showsConnectChestLeads = machineSetup.raise({
  type: "msg.add",
  key: "connectChestLeads",
  durationMs: TWELVE_LEAD_MESSAGE_MS,
});

/** AQ01 to AQ04, AQ18: what 12-LEAD does when no 12-lead runs. */
const pressedWhileIdle = [
  { guard: and([keyActs, "ecgUnavailable"]), actions: showsUnavailable },
  { guard: and([keyActs, "chestLeadsMissing"]), actions: showsConnectChestLeads },
  { guard: and([keyActs, "patientStored"]), target: "acquiring", actions: "beginTwelveLead" },
  { guard: keyActs, target: "age", actions: "beginTwelveLead" },
] as const;

/** The status row text of a state that shows one (L15-L12-004): added at the entry, removed at the exit. */
const showsMessage = (key: "acquiringTwelveLead" | "analyzingTwelveLead" | "noisyTwelveLead") =>
  ({
    entry: machineSetup.raise({ type: "msg.add", key }),
    exit: machineSetup.raise({ type: "msg.remove", key }),
  }) as const;

/**
 * The `acquisition` region (AQ01 to AQ18): `idle`, the prompts `age` and `sex`, `acquiring`,
 * `noisy` and `analyzing`. The prompts are menus of the `ui` region; the record is made by the
 * runtime from the effect of AQ15. AQ19 to AQ21 (snapshot, automatic 12-lead) are not in 1.0
 * (docs/ideas.md).
 */
export const acquisitionRegion = machineSetup.createStateConfig({
  initial: "idle",
  on: {
    /** AQ15, L15-SET-083, TL-12: the shared 12-lead view opens with the record. */
    "timer.printStart": { actions: "openTwelveLeadView" },
  },
  states: {
    idle: { on: { "press.twelveLead": pressedWhileIdle } },
    age: {
      initial: "opening",
      always: stopsWhenCableLost,
      on: promptStopKeys,
      states: {
        /** AQ03: the age prompt opens about 1 s after the press. */
        opening: { after: { twelveLeadPromptOpen: "open" } },
        open: {
          entry: "openAgePrompt",
          exit: "closeAgePrompt",
          on: {
            /** AQ05 */
            "dial.rotate": { actions: "turnAge" },
            /** AQ06 */
            "dial.press": { target: SEX, actions: "acceptAge" },
            /** AQ07, UI14 */
            "ui.menuTimeout": { guard: "agePromptTimedOut", target: SEX, actions: "acceptAge" },
          },
        },
      },
    },
    sex: {
      entry: "openSexPrompt",
      exit: "closeSexPrompt",
      always: stopsWhenCableLost,
      on: {
        ...promptStopKeys,
        /** AQ08 */
        "dial.rotate": { actions: "turnSex" },
        /** AQ09 */
        "dial.press": { target: ACQUIRING, actions: "acceptSex" },
        /** AQ07, UI14 */
        "ui.menuTimeout": { guard: "sexPromptTimedOut", target: ACQUIRING, actions: "acceptSex" },
      },
    },
    acquiring: {
      ...showsMessage("acquiringTwelveLead"),
      /** AQ14 */
      after: { twelveLeadAcquire: "analyzing" },
      /** AQ17, AQ10: the cable is lost; a cause of noise, also on entry, pauses the acquisition. */
      always: [stopsWhenCableLost, { guard: "noiseNow", target: "noisy" }],
      on: stopKeys,
    },
    noisy: {
      ...showsMessage("noisyTwelveLead"),
      after: {
        /** AQ13 */
        twelveLeadNoiseCancel: {
          target: "idle",
          actions: machineSetup.raise({
            type: "msg.add",
            key: "excessiveNoiseTwelveLead",
            durationMs: TWELVE_LEAD_MESSAGE_MS,
          }),
        },
      },
      /** AQ11: the last cause of noise is gone, the acquisition starts over with a full 11 s. */
      always: [stopsWhenCableLost, { guard: "noNoise", target: "acquiring" }],
      on: {
        ...stopKeys,
        /** AQ12: 12-LEAD accepts the noisy data, not under a dialog of the Manual access (OQ-373) nor during the discharge display (OQ-374). */
        "press.twelveLead": {
          guard: noDialogNoDischarge,
          target: "analyzing",
          actions: "acceptNoise",
        },
      },
    },
    analyzing: {
      entry: ["endWindow", machineSetup.raise({ type: "msg.add", key: "analyzingTwelveLead" })],
      exit: machineSetup.raise({ type: "msg.remove", key: "analyzingTwelveLead" }),
      /** AQ15 */
      after: { twelveLeadAnalyze: { target: "idle", actions: "finishTwelveLead" } },
      always: stopsWhenCableLost,
      on: stopKeys,
    },
  },
});
