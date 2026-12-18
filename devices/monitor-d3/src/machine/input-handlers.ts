import type { MonitorD3Mode } from "@openresus/protocol";

import type { DetentParams, ModeParams } from "./actions/input-actions.js";

/** The call of the action that routes a key press. */
export interface RouteKeyCall {
  readonly type: "routeKey";
  readonly params: ModeParams;
}

/** The call of the action that routes a detent of the navigation knob. */
export interface RouteDetentCall {
  readonly type: "routeDetent";
  readonly params: DetentParams;
}

/** The call of the action that routes a press of the navigation knob. */
export interface RouteKnobPressCall {
  readonly type: "routeKnobPress";
  readonly params: ModeParams;
}

/** The call of an action that takes the mode as its parameter. */
export interface ModeCall<TName extends string> {
  readonly actions: ModeActionCall<TName>;
}

/** An action call with the mode as its parameter. */
export interface ModeActionCall<TName extends string> {
  readonly type: TName;
  readonly params: ModeParams;
}

/** The transition of a key press. */
export interface RouteKeyTransition {
  readonly actions: RouteKeyCall;
}

/** The transition of a detent of the navigation knob. */
export interface RouteDetentTransition {
  readonly actions: RouteDetentCall;
}

/** The transition of a press of the navigation knob. */
export interface RouteKnobPressTransition {
  readonly actions: RouteKnobPressCall;
}

/** The transition of an event that runs one named action with no parameter. */
export interface NamedActionTransition<TName extends string> {
  readonly actions: TName;
}

/** The `on` map of a mode state for the input events. */
export interface ModeInputHandlers {
  readonly "press.*": RouteKeyTransition;
  readonly "navKnob.rotateCw": RouteDetentTransition;
  readonly "navKnob.rotateCcw": RouteDetentTransition;
  readonly "navKnob.press": RouteKnobPressTransition;
  readonly "key.lead": NamedActionTransition<"leadKey">;
  readonly "key.gain": NamedActionTransition<"gainKey">;
  readonly "key.nibp": NamedActionTransition<"nibpKey">;
  readonly "key.alarmPause": NamedActionTransition<"alarmPauseKey">;
  readonly "key.menu": ModeCall<"menuKey">;
  readonly "key.event": ModeCall<"eventKey">;
  readonly "panel.open": ModeCall<"openPanelEvent">;
  readonly "dialog.close": ModeCall<"closeDialog">;
}

/**
 * The transitions of the input events inside a mode (01-controls, "Control matrix"): a key press
 * goes to the pipeline, which reads the control matrix for the mode, and so do the navigation knob
 * events. A release has no handler: it has no effect (D3-CTL-021). `key.menu` and `key.event` open
 * and close the panels and mark events, `panel.open` opens the panel of a block and `dialog.close`
 * closes the open dialog as its `Cancel`. The handlers sit in the mode states, so they run only
 * while `on` (D3-CTL-024), the lamp test included.
 *
 * @param mode - The mode of the state the handlers belong to.
 * @returns The `on` map of the mode state.
 */
export function inputHandlers(mode: MonitorD3Mode): ModeInputHandlers {
  return {
    "press.*": { actions: { type: "routeKey", params: { mode } } },
    "navKnob.rotateCw": { actions: { type: "routeDetent", params: { mode, delta: 1 } } },
    "navKnob.rotateCcw": { actions: { type: "routeDetent", params: { mode, delta: -1 } } },
    "navKnob.press": { actions: { type: "routeKnobPress", params: { mode } } },
    "key.lead": { actions: "leadKey" },
    "key.gain": { actions: "gainKey" },
    "key.nibp": { actions: "nibpKey" },
    "key.alarmPause": { actions: "alarmPauseKey" },
    "key.menu": { actions: { type: "menuKey", params: { mode } } },
    "key.event": { actions: { type: "eventKey", params: { mode } } },
    "panel.open": { actions: { type: "openPanelEvent", params: { mode } } },
    "dialog.close": { actions: { type: "closeDialog", params: { mode } } },
  };
}

/** The `on` map of the Manual Defib mode state for the keys and soft keys of the therapy (07, 08). */
export interface ManualHandlers {
  readonly "key.energyUp": NamedActionTransition<"energyUpKey">;
  readonly "key.energyDown": NamedActionTransition<"energyDownKey">;
  readonly "release.energyUp": NamedActionTransition<"energyUpRelease">;
  readonly "release.energyDown": NamedActionTransition<"energyDownRelease">;
  readonly "key.charge": NamedActionTransition<"chargeKey">;
  readonly "key.shock": NamedActionTransition<"shockKey">;
  readonly "release.shock": NamedActionTransition<"shockRelease">;
  readonly "therapy.disarm": NamedActionTransition<"disarmPress">;
  readonly "sync.enter": NamedActionTransition<"syncEnter">;
  readonly "sync.confirm": NamedActionTransition<"syncConfirmed">;
  readonly "sync.local": NamedActionTransition<"syncConfirmed">;
  readonly "sync.remote": NamedActionTransition<"syncRemote">;
  readonly "sync.exit": NamedActionTransition<"syncExit">;
}

/**
 * The transitions of the energy keys, `Charge`, `Shock` and the therapy soft keys inside Manual
 * Defib mode (07, 08): they sit in the mode state of `manual`, so they act only there. The release of
 * an energy key ends its repeat (D3-MAN-019), the release of Shock cancels a held synchronised
 * shock (D3-SYN-014).
 *
 * @returns The `on` map to add to the Manual Defib mode state.
 */
export function manualHandlers(): ManualHandlers {
  return {
    "key.energyUp": { actions: "energyUpKey" },
    "key.energyDown": { actions: "energyDownKey" },
    "release.energyUp": { actions: "energyUpRelease" },
    "release.energyDown": { actions: "energyDownRelease" },
    "key.charge": { actions: "chargeKey" },
    "key.shock": { actions: "shockKey" },
    "release.shock": { actions: "shockRelease" },
    "therapy.disarm": { actions: "disarmPress" },
    "sync.enter": { actions: "syncEnter" },
    "sync.confirm": { actions: "syncConfirmed" },
    "sync.local": { actions: "syncConfirmed" },
    "sync.remote": { actions: "syncRemote" },
    "sync.exit": { actions: "syncExit" },
  };
}

/** The `on` map of the AED mode state for the Shock key and the soft keys of the AED (06). */
export interface AedHandlers {
  readonly "key.shock": NamedActionTransition<"shockKey">;
  readonly "aed.pauseForCpr": NamedActionTransition<"aedPauseForCpr">;
  readonly "aed.resumeAnalyzing": NamedActionTransition<"aedResumeAnalyzing">;
}

/**
 * The transitions of the Shock key and the `Pause for CPR` and `Resume Analyzing` soft keys inside
 * AED mode (06): they sit in the mode state of `aed`, so they act only there. The energy keys and
 * Charge have no handler there (D3-AED-098), the release of Shock has none anywhere in AED mode.
 *
 * @returns The `on` map to add to the AED mode state.
 */
export function aedHandlers(): AedHandlers {
  return {
    "key.shock": { actions: "shockKey" },
    "aed.pauseForCpr": { actions: "aedPauseForCpr" },
    "aed.resumeAnalyzing": { actions: "aedResumeAnalyzing" },
  };
}

/** The `on` map of the Pacer mode state for the soft keys and the edits of the pacer (09). */
export interface PacerHandlers {
  readonly "pacer.start": NamedActionTransition<"pacerStart">;
  readonly "pacer.stop": NamedActionTransition<"pacerStop">;
  readonly "pacer.fourToOne": NamedActionTransition<"pacerFourToOne">;
  readonly "release.soft2": NamedActionTransition<"pacerFourToOneRelease">;
  readonly "pacer.setRate": NamedActionTransition<"pacerSetRate">;
  readonly "pacer.setOutput": NamedActionTransition<"pacerSetOutput">;
  readonly "pacer.setMode": NamedActionTransition<"pacerSetMode">;
  readonly "pacer.wake": NamedActionTransition<"pacerWake">;
}

/**
 * The transitions of the pacer soft keys, the field edits and the pulse wake-up inside Pacer mode
 * (09): they sit in the mode state of `pacer`, so they act only there. The release of `soft2` ends
 * a `4:1` hold (D3-CTL-020, D3-PAC-033); a release without a hold changes nothing.
 *
 * @returns The `on` map to add to the Pacer mode state.
 */
export function pacerHandlers(): PacerHandlers {
  return {
    "pacer.start": { actions: "pacerStart" },
    "pacer.stop": { actions: "pacerStop" },
    "pacer.fourToOne": { actions: "pacerFourToOne" },
    "release.soft2": { actions: "pacerFourToOneRelease" },
    "pacer.setRate": { actions: "pacerSetRate" },
    "pacer.setOutput": { actions: "pacerSetOutput" },
    "pacer.setMode": { actions: "pacerSetMode" },
    "pacer.wake": { actions: "pacerWake" },
  };
}
