import { startMetronomeTimer, stopMetronomeTimer } from "./metronome-effects.js";
import { modeLogText, stopLogText } from "./metronome-log.js";
import { freshMetronome, isMetronomeRunning } from "./metronome-model.js";
import {
  compressionPeriodMs,
  cycleLengthOf,
  isHighCompression,
  ventilationMsOf,
} from "./metronome-pattern.js";
import { VENT_CUE_MS } from "./metronome-times.js";

import type {
  MetronomeEffect,
  MetronomeInput,
  MetronomeStep,
  MetronomeTimerName,
  MetronomeTone,
} from "./metronome-effects.js";
import type { MetronomeMode, MetronomeState } from "./metronome-model.js";

/** The mode a menu entry or a key selects: one of the five patterns or `off` (CP05, CP06). */
export type MetronomeSelection = MetronomeMode | "off";

/** A mode was applied by the menu (`softkeyMenu.apply`, CP05, CP06). */
export interface MetronomeSelectEvent {
  readonly kind: "select";
  readonly selection: MetronomeSelection;
}

/** The menu row `Volume <n>` was confirmed (`softkeyMenu.number`, CP09, CP24). */
export interface MetronomeVolumeEvent {
  readonly kind: "volume";
  readonly n: number;
}

/** The other regions pause, resume or stop the metronome, or manual or AED mode was entered (CP18 to CP21, CP23). */
export interface MetronomeSignalEvent {
  readonly kind: "pause" | "resume" | "stop" | "manualEntered" | "aedEntered";
}

/** A timer of the region fired. */
export interface MetronomeTimerEvent {
  readonly kind: "timer";
  readonly name: MetronomeTimerName;
}

/** What happened to the region `metronome` (13-statechart, region `metronome`). */
export type MetronomeEvent =
  MetronomeSelectEvent | MetronomeVolumeEvent | MetronomeSignalEvent | MetronomeTimerEvent;

/** The tones of the compression `compression` of a cycle: high for the last five of a ratio cycle (CP15). */
function compressionTone(mode: MetronomeMode, compression: number): MetronomeTone {
  return isHighCompression(mode, compression) ? "tone-metronome-high" : "tone-metronome";
}

/** The timers that stop when the tones stop (CP14, CP18). */
const STOP_ALL_TIMERS: readonly MetronomeEffect[] = [
  stopMetronomeTimer("tock"),
  stopMetronomeTimer("ventilation"),
  stopMetronomeTimer("ventCue"),
];

/** What silences a phase: the timers, and the ventilation cue that may still sound (CP14, CP18). */
function silence(state: MetronomeState): readonly MetronomeEffect[] {
  if (state.phase === "off") {
    return [];
  }
  return state.phase === "ventilation"
    ? [...STOP_ALL_TIMERS, { kind: "tone", id: "tone-ventilation", on: false }]
    : STOP_ALL_TIMERS;
}

/**
 * Compression 1 of a new cycle sounds at once and the next one follows after the period (CP13,
 * CP17, CP19, CP21).
 *
 * @param mode - The mode that runs.
 * @param input - What the step looks at.
 * @param before - What happens before the first tone.
 * @param after - What is reported after the first tone.
 * @returns The step.
 */
function startCycle(
  mode: MetronomeMode,
  input: MetronomeInput,
  before: readonly MetronomeEffect[],
  after: readonly MetronomeEffect[],
): MetronomeStep {
  return {
    state: { phase: "compressions", mode, compression: 1 },
    effects: [
      ...before,
      { kind: "tone", id: compressionTone(mode, 1), on: true },
      startMetronomeTimer("tock", compressionPeriodMs(mode, input.setup)),
      ...after,
    ],
  };
}

/** The log line and the action that report a mode that starts or changes (CP13, CP22). */
function report(mode: MetronomeMode): readonly MetronomeEffect[] {
  return [
    { kind: "log", text: modeLogText(mode) },
    { kind: "send", mode },
  ];
}

/** CP14, CP20: the metronome stops from any state it is on in; off stays off, so the action goes out once. */
function stop(state: MetronomeState): MetronomeStep {
  if (state.phase === "off" || state.mode === undefined) {
    return { state, effects: [] };
  }
  return {
    state: freshMetronome(),
    effects: [
      ...silence(state),
      { kind: "log", text: stopLogText(state.mode) },
      { kind: "send", mode: undefined },
    ],
  };
}

/** CP13, CP21, CP22: a mode is applied. */
function select(state: MetronomeState, mode: MetronomeMode, input: MetronomeInput): MetronomeStep {
  if (state.mode === mode && state.phase !== "off") {
    return { state, effects: [] };
  }
  if (state.phase === "paused") {
    return { state: { ...state, mode }, effects: report(mode) };
  }
  return startCycle(mode, input, silence(state), report(mode));
}

/** CP18: the tones stop at ready; the line keeps the mode and nothing goes to the server. */
function pause(state: MetronomeState): MetronomeStep {
  return isMetronomeRunning(state)
    ? { state: { ...state, phase: "paused" }, effects: silence(state) }
    : { state, effects: [] };
}

/** CP19: the pause ends with compression 1 of a new cycle in the mode valid now (OQ-702). */
function resume(state: MetronomeState, input: MetronomeInput): MetronomeStep {
  if (state.phase !== "paused" || state.mode === undefined) {
    return { state, effects: [] };
  }
  return startCycle(state.mode, input, [], []);
}

/**
 * CP21, CP23: manual or AED mode was entered; a metronome that is off starts in the mode of the
 * setup for that mode (C3-CPR-018, C3-AED-060, C3-SET-110, OQ-703).
 */
function autostart(
  state: MetronomeState,
  input: MetronomeInput,
  mode: "manual" | "aed",
): MetronomeStep {
  const { autostartManual, autostartAed } = input.setup.metronome;
  const wanted = mode === "manual" ? autostartManual : autostartAed;
  return state.phase === "off" && wanted !== "off"
    ? startCycle(wanted, input, [], report(wanted))
    : { state, effects: [] };
}

/** CP24: the volume of the menu is the volume of the compression tone and, unless it is off in the setup, of the ventilation tone. */
function setVolume(state: MetronomeState, n: number, input: MetronomeInput): MetronomeStep {
  const ventilation: readonly MetronomeEffect[] =
    input.setup.metronome.ventilationToneVolume === "off"
      ? []
      : [{ kind: "volume", source: "ventilation", volume: n }];
  return {
    state,
    effects: [{ kind: "volume", source: "compression", volume: n }, ...ventilation],
  };
}

/** CP15, CP16: the next compression of the cycle, or the ventilation phase after the last one. */
function onTock(state: MetronomeState, input: MetronomeInput): MetronomeStep {
  const { mode } = state;
  if (state.phase !== "compressions" || mode === undefined) {
    return { state, effects: [] };
  }
  const cycle = cycleLengthOf(mode);
  if (cycle === undefined || state.compression < cycle) {
    const compression = cycle === undefined ? 1 : state.compression + 1;
    return {
      state: { ...state, compression },
      effects: [
        { kind: "tone", id: compressionTone(mode, compression), on: true },
        startMetronomeTimer("tock", compressionPeriodMs(mode, input.setup)),
      ],
    };
  }
  return {
    state: { ...state, phase: "ventilation" },
    effects: [
      { kind: "tone", id: "tone-ventilation", on: true },
      startMetronomeTimer("ventCue", VENT_CUE_MS),
      startMetronomeTimer("ventilation", ventilationMsOf(mode, input.setup)),
    ],
  };
}

/** The timer handlers of the region by the name of the timer. */
function onTimer(
  state: MetronomeState,
  name: MetronomeTimerName,
  input: MetronomeInput,
): MetronomeStep {
  if (name === "tock") {
    return onTock(state, input);
  }
  if (state.phase !== "ventilation" || state.mode === undefined) {
    return { state, effects: [] };
  }
  // CP25 sounds the second cue; CP17 starts the next cycle while that cue may still sound (C3-SND-023).
  return name === "ventCue"
    ? { state, effects: [{ kind: "tone", id: "tone-ventilation", on: true }] }
    : startCycle(state.mode, input, [], []);
}

/**
 * One step of the region `metronome` (13-statechart, CP13 to CP25): a pure function of the state,
 * the event and the setup. The machine applies the new state and the effects.
 *
 * @param state - The state before the event.
 * @param event - The event.
 * @param input - What the step looks at.
 * @returns The new state and the effects, in order.
 */
export function stepMetronome(
  state: MetronomeState,
  event: MetronomeEvent,
  input: MetronomeInput,
): MetronomeStep {
  switch (event.kind) {
    case "select":
      return event.selection === "off" ? stop(state) : select(state, event.selection, input);
    case "volume":
      return setVolume(state, event.n, input);
    case "pause":
      return pause(state);
    case "resume":
      return resume(state, input);
    case "stop":
      return stop(state);
    case "manualEntered":
      return autostart(state, input, "manual");
    case "aedEntered":
      return autostart(state, input, "aed");
    case "timer":
      return onTimer(state, event.name, input);
  }
}
