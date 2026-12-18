import { entryOf } from "../lookup.js";
import { FACTORY_ALARMS, QUIET_FACTS } from "./alarm-facts.test-support.js";
import { presentationOf } from "./alarm-presentation.js";
import { FRESH_ALARMS, settleAlarms } from "./alarm-runtime.js";
import { INITIAL_ALARM_STATE } from "./alarm-state.js";
import { applyTrigger } from "./alarm-trigger.js";

import type { AlarmId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmPresentation, PresentedAlarm } from "./alarm-presentation.js";
import type { AlarmRuntime } from "./alarm-runtime.js";
import type { AlarmSettings } from "./alarm-settings.js";
import type {
  AlarmModeName,
  AlarmStateName,
  AlarmStateSlice,
  AlarmStateTrigger,
} from "./alarm-state.js";

/** The pure alarm system of the device without the machine: the same functions the machine calls, driven by hand. */
export interface AlarmSim {
  readonly nowMs: () => number;
  readonly slice: () => AlarmStateSlice;
  readonly runtime: () => AlarmRuntime;
  readonly settings: () => AlarmSettings;
  readonly facts: () => AlarmFacts;
  readonly name: () => AlarmStateName;
  /** Moves the clock and settles. */
  readonly advance: (ms: number) => void;
  /** Changes the facts and settles. */
  readonly set: (changes: Partial<AlarmFacts>) => void;
  /** Replaces the alarm settings in force and settles. */
  readonly configure: (settings: AlarmSettings) => void;
  /** Applies a trigger of the alarm system and settles; `mode` is the mode after a `mode.*` trigger. */
  readonly trigger: (trigger: AlarmStateTrigger, volume?: number) => void;
  readonly settle: () => void;
  readonly presentation: () => AlarmPresentation;
  readonly alarm: (id: AlarmId) => PresentedAlarm | undefined;
}

/** What a simulation starts with. */
export interface SimOptions {
  readonly facts?: AlarmFacts;
  readonly settings?: AlarmSettings;
  /** `false` leaves the lamp test running: the alarms do not run. */
  readonly running?: boolean;
  readonly profileVolume?: number;
}

const MODE_OF_TRIGGER: Readonly<Record<AlarmStateTrigger, AlarmModeName | undefined>> = {
  "lampTest.end": undefined,
  "mode.monitor": "monitor",
  "mode.manual": "manual",
  "mode.aed": "aed",
  "mode.pacer": "pacer",
  "sync.entered": undefined,
  "sync.exited": undefined,
  "press.pause": undefined,
  "timer.pause": undefined,
  "volume.set": undefined,
  "press.reset": undefined,
  "power.off": undefined,
};

function modeOf(trigger: AlarmStateTrigger, current: AlarmModeName): AlarmModeName {
  return entryOf(MODE_OF_TRIGGER, trigger) ?? current;
}

/**
 * A hand-driven alarm system: the state, the instances and the settings change through
 * `applyTrigger` and `settleAlarms`, exactly as the machine does it.
 *
 * @param options - The start.
 * @returns The simulation.
 */
export function createAlarmSim(options: SimOptions = {}): AlarmSim {
  let nowMs = 0;
  let facts = options.facts ?? QUIET_FACTS;
  let settings = options.settings ?? FACTORY_ALARMS;
  let slice = INITIAL_ALARM_STATE;
  let runtime: AlarmRuntime =
    options.running === false ? FRESH_ALARMS : { ...FRESH_ALARMS, running: true };
  const settle = (): void => {
    runtime = settleAlarms(runtime, { facts, settings, slice, nowMs });
  };
  settle();
  return {
    nowMs: () => nowMs,
    slice: () => slice,
    runtime: () => runtime,
    settings: () => settings,
    facts: () => facts,
    name: () => slice.name,
    advance: (ms): void => {
      nowMs += ms;
      settle();
    },
    set: (changes): void => {
      facts = { ...facts, ...changes };
      settle();
    },
    configure: (next): void => {
      settings = next;
      settle();
    },
    trigger: (trigger, volume): void => {
      const mode = modeOf(trigger, facts.mode);
      const result = applyTrigger(
        {
          slice,
          runtime,
          settings,
          profileVolume: options.profileVolume ?? 2,
          mode,
          pacerLeadOff:
            facts.mode === "pacer" && facts.pacer.some((fact) => fact.id === "pacerEcgLeadOff"),
          nowMs,
        },
        volume === undefined ? { trigger } : { trigger, volume },
      );
      ({ slice, runtime, settings } = result);
      if (trigger.startsWith("mode.")) {
        facts = { ...facts, mode };
      }
      settle();
    },
    settle,
    presentation: () => presentationOf({ runtime, slice, settings, facts, nowMs }),
    alarm: (id) =>
      presentationOf({ runtime, slice, settings, facts, nowMs }).alarms.find(
        (entry) => entry.id === id,
      ),
  };
}
