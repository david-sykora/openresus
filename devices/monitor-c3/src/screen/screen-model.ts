import { createMemo } from "solid-js";

import type { SignalHistory } from "@openresus/device-sdk/twelve-lead";
import type { PatientSnapshot } from "@openresus/protocol";
import type { PacingOverlay } from "@openresus/waveforms";

import {
  channelDisplayOf,
  cuffPressureOf,
  ecg12DisplayOf,
  drawnModeOf,
  isPanelDrawn,
  menuModelOf,
  menuViewOf,
  messageLineOf,
  nibpDisplayOf,
  pacerDisplayOf,
  pacerMarkersOf,
  paletteOf,
  screenOf,
  softkeyLineOf,
  statusLineOf,
  therapyDisplayOf,
} from "../machine/index.js";
import { sameData } from "./stable.js";

import type {
  ChannelDisplay,
  Ecg12Display,
  DrawStage,
  MachineSnapshot,
  MenuModel,
  MessageLine,
  NibpDisplay,
  PacerDisplay,
  PacerMarkers,
  PaletteName,
  ScreenState,
  SoftkeyLine,
  StatusLine,
  TherapyDisplay,
} from "../machine/index.js";
import type { AreaHooks, ChannelSettings, MenuView } from "../menus/area-hooks.js";
import type { FieldId } from "../menus/field-order.js";
import type { MetronomeMenuView } from "../metronome/metronome-menu.js";
import type { PacerMenuView } from "../pacer/pacer-model.js";
import type { AedMenuView } from "../therapy/aed-view.js";
import type { TherapyMenuView } from "../therapy/manual-instruction.js";
import type { FrozenWindow } from "../twelve-lead/index.js";
import type { Accessor } from "solid-js";

/** What the screen reads: the machine and a tick that makes the clocks read again. */
export interface ScreenSources {
  readonly snapshot: Accessor<MachineSnapshot>;
  /** Changes with the injected clock so that the time block and the timed notes redraw (C3-SCR-098). */
  readonly tick: Accessor<number>;
  /** The history of the inputs of the ECG by session time: the preview of the diagnostic ECG samples it (C3-L12-018). */
  readonly signalHistory: Accessor<SignalHistory>;
  /** The session time from which the history covers the signal; `undefined` while it covers nothing (OQ-847). */
  readonly historyCoveredFromMs: Accessor<number | undefined>;
  /** The window `Start` saved: the frozen grid draws it (C3-L12-026); `undefined` without one (OQ-845, OQ-847). */
  readonly ecg12Window: Accessor<FrozenWindow | undefined>;
}

/** The screen as a function of the machine state and the injected clock. */
export interface ScreenModel {
  readonly screen: Accessor<ScreenState>;
  readonly palette: Accessor<PaletteName>;
  /** The mode and the setup that the areas may look at (hooks). */
  readonly view: Accessor<MenuView>;
  /** The therapy panel and its softkey row are drawn; `false` between 0.7 s and 1.8 s after the AED key from monitoring mode (C3-AED-004, OQ-803). */
  readonly panelDrawn: Accessor<boolean>;
  readonly statusLine: Accessor<StatusLine>;
  readonly messageLine: Accessor<MessageLine | undefined>;
  readonly softkeyLine: Accessor<SoftkeyLine>;
  readonly menu: Accessor<MenuModel | undefined>;
  /** The field that carries the highlight fill: while it is highlighted or its context menu is open (C3-SCR-047, C3-SCR-048). */
  readonly highlightedField: Accessor<FieldId | undefined>;
  /** The time of the injected clock, read again with every tick (the QRS markers are erased by the sweep, C3-ECG-008). */
  readonly nowMs: Accessor<number>;
  /** What the monitoring channels draw: curves, values, symbols (04). */
  readonly channels: Accessor<ChannelDisplay>;
  /** What the NIBP user interface and the NIBP field draw (04). */
  readonly nibp: Accessor<NibpDisplay>;
  /** What the therapy panel draws; `undefined` while another screen is on display (C3-MAN-004), read again with every tick for the charge bar. */
  readonly therapy: Accessor<TherapyDisplay | undefined>;
  /** The pressure of the cuff bar in mmHg, read again with every tick (C3-NBP-008). */
  readonly cuffMmHg: Accessor<number>;
  /** The latest patient snapshot, read by the samplers of the curves when a frame asks (C3-SCR-098). */
  readonly patient: Accessor<PatientSnapshot | undefined>;
  /** What the pacer panel draws; `undefined` while another screen is on display (C3-PAC-009). */
  readonly pacer: Accessor<PacerDisplay | undefined>;
  /** `STIM`, the large lozenge and the pulse times for the spikes, read again with every tick (C3-PAC-041 to C3-PAC-046, C3-PAC-091). */
  readonly pacerMarkers: Accessor<PacerMarkers>;
  /** The pacing overlay of the pacer, read by the samplers of the curves when a frame asks (C3-PAC-038). */
  readonly pacing: Accessor<PacingOverlay | undefined>;
  /** The clock times of the shocks the device delivered, read by the ECG samplers when a frame asks (C3-ECG-036). */
  readonly shockTimes: Accessor<readonly number[]>;
  /** What the areas contribute: texts of the instruction line and the fields (C3-MSG-019, C3-MSG-020). */
  readonly hooks: Accessor<AreaHooks>;
  /** What the diagnostic ECG draws; `open` is false while it is closed (C3-L12-008). */
  readonly ecg12: Accessor<Ecg12Display>;
  /** The sources of the grid of the diagnostic ECG: the history for the preview and the saved window (C3-L12-018, C3-L12-026). */
  readonly ecg12Sources: Ecg12Sources;
}

/** The sources of the grid of the diagnostic ECG (C3-L12-018, C3-L12-026). */
export interface Ecg12Sources {
  readonly history: Accessor<SignalHistory>;
  readonly coveredFromMs: Accessor<number | undefined>;
  readonly window: Accessor<FrozenWindow | undefined>;
}

/** The order of the progressive draw (C3-PWR-010 steps 5 to 8). */
const DRAW_ORDER: readonly DrawStage[] = [
  "softkeyLine",
  "softkeyLabels",
  "curveArea",
  "curveLabels",
  "parameterArea",
  "statusLine",
];

/**
 * Whether the progressive draw has reached a stage: everything is drawn on the home screen, and
 * during the draw the stage and the stages before it (C3-PWR-010).
 *
 * @param screen - The screen.
 * @param stage - The part of the screen.
 * @returns True when the part is drawn.
 */
export function stageReached(screen: ScreenState, stage: DrawStage): boolean {
  if (screen.name === "home") {
    return true;
  }
  const current = DRAW_ORDER.findIndex((entry) => entry === screen.startup);
  return screen.name === "drawing" && current >= DRAW_ORDER.indexOf(stage);
}

/**
 * The palette on screen: the palette of the mission once the device is on; during the start-up the
 * draw ends in the palette of the setup profile (C3-SCR-080, C3-PWR-010).
 */
function screenPaletteOf(snapshot: MachineSnapshot): PaletteName {
  return snapshot.matches("on") ? paletteOf(snapshot) : snapshot.context.setup.display.colours;
}

/** The settings of the monitoring channels in two views are the same. */
function sameChannels(first: ChannelSettings, second: ChannelSettings): boolean {
  return (
    first.display === second.display &&
    first.leads === second.leads &&
    first.leadSet === second.leadSet &&
    first.qrsVolume === second.qrsVolume &&
    first.co2Phase === second.co2Phase
  );
}

/** The state of AED mode in two views is the same. */
function sameAed(first: AedMenuView | undefined, second: AedMenuView | undefined): boolean {
  if (first === undefined || second === undefined) {
    return first === second;
  }
  return (
    first.phase === second.phase &&
    first.instruction === second.instruction &&
    first.jogSymbol === second.jogSymbol &&
    first.energySoftkeys === second.energySoftkeys &&
    first.energyOwnsJog === second.energyOwnsJog
  );
}

/** The state of manual and AED mode in two views is the same. */
function sameTherapy(first: TherapyMenuView, second: TherapyMenuView): boolean {
  return (
    first.phase === second.phase &&
    first.instruction === second.instruction &&
    first.jogSymbol === second.jogSymbol &&
    first.jogOnEnergy === second.jogOnEnergy &&
    first.cableConnected === second.cableConnected &&
    sameAed(first.aed, second.aed)
  );
}

/** The state of the CPR metronome in two views is the same. */
function sameMetronome(first: MetronomeMenuView, second: MetronomeMenuView): boolean {
  return (
    first.mode === second.mode && first.volume === second.volume && first.running === second.running
  );
}

/** The pacer panel in two views is the same. */
function samePacer(first: PacerMenuView, second: PacerMenuView): boolean {
  return (
    first.panel === second.panel &&
    first.therapy === second.therapy &&
    first.promptForm === second.promptForm &&
    first.prompt === second.prompt &&
    first.mode === second.mode &&
    first.intensityMa === second.intensityMa &&
    first.frequency === second.frequency &&
    first.note === second.note &&
    first.cableConnected === second.cableConnected &&
    first.overdriveAllowed === second.overdriveAllowed
  );
}

/** Two views are the same when the mode, the setup and every setting of the channels, the NIBP, manual mode, the metronome and the pacer are the same. */
function sameView(left: MenuView, right: MenuView): boolean {
  return (
    left.mode === right.mode &&
    left.setup === right.setup &&
    sameChannels(left.channels, right.channels) &&
    left.nibp.ui === right.nibp.ui &&
    left.nibp.meas === right.nibp.meas &&
    left.nibp.interval === right.nibp.interval &&
    sameTherapy(left.therapy, right.therapy) &&
    sameMetronome(left.metronome, right.metronome) &&
    samePacer(left.pacer, right.pacer)
  );
}

/** `STIM`, the lozenge and the pulse times, read again with every tick; a redraw happens only when they change. */
function pacerMarkersMemo(sources: ScreenSources): Accessor<PacerMarkers> {
  return createMemo(
    () => {
      sources.tick();
      const { snapshot } = sources;
      return pacerMarkersOf(snapshot(), snapshot().context.clock.now());
    },
    undefined,
    { equals: sameData },
  );
}

/** Two displays of the diagnostic ECG are the same when they differ only in the time since the preview opened, which no drawing reads. */
function sameEcg12(left: Ecg12Display, right: Ecg12Display): boolean {
  return sameData(
    { ...left, previewElapsedMs: undefined },
    { ...right, previewElapsedMs: undefined },
  );
}

/** What the diagnostic ECG draws, read again with every tick; a redraw happens only when it changes. */
function ecg12Memo(sources: ScreenSources): Accessor<Ecg12Display> {
  return createMemo(
    () => {
      sources.tick();
      const { snapshot } = sources;
      return ecg12DisplayOf(snapshot(), snapshot().context.clock.now());
    },
    undefined,
    { equals: sameEcg12 },
  );
}

/** The sources of the grid of the diagnostic ECG (C3-L12-018, C3-L12-026). */
function ecg12SourcesOf(sources: ScreenSources): Ecg12Sources {
  return {
    history: sources.signalHistory,
    coveredFromMs: sources.historyCoveredFromMs,
    window: sources.ecg12Window,
  };
}

function highlightOf(menu: MenuModel | undefined): FieldId | undefined {
  return menu?.kind === "highlight" || menu?.kind === "context" ? menu.field : undefined;
}

/**
 * Derives what the screen draws from the machine, with one memo for each part so that a part
 * redraws only when its own data changes.
 *
 * @param sources - The machine snapshot and the clock tick.
 * @returns The accessors of the parts.
 */
export function createScreenModel(sources: ScreenSources): ScreenModel {
  const menu = createMemo(() => menuModelOf(sources.snapshot()));
  return {
    screen: createMemo(() => screenOf(sources.snapshot())),
    palette: createMemo(() => screenPaletteOf(sources.snapshot())),
    view: createMemo(
      () => {
        const { context } = sources.snapshot();
        return menuViewOf(context, drawnModeOf(context));
      },
      undefined,
      { equals: sameView },
    ),
    panelDrawn: createMemo(() => isPanelDrawn(sources.snapshot().context)),
    statusLine: createMemo(() => {
      sources.tick();
      return statusLineOf(sources.snapshot());
    }),
    messageLine: createMemo(() => {
      sources.tick();
      return messageLineOf(sources.snapshot());
    }),
    softkeyLine: createMemo(() => softkeyLineOf(sources.snapshot(), true)),
    menu,
    channels: createMemo(() => channelDisplayOf(sources.snapshot()), undefined, {
      equals: sameData,
    }),
    nibp: createMemo(() => nibpDisplayOf(sources.snapshot()), undefined, { equals: sameData }),
    therapy: createMemo(
      () => {
        sources.tick();
        const { snapshot } = sources;
        return therapyDisplayOf(snapshot(), snapshot().context.clock.now());
      },
      undefined,
      { equals: sameData },
    ),
    cuffMmHg: createMemo(() => {
      sources.tick();
      const { snapshot } = sources;
      return cuffPressureOf(snapshot(), snapshot().context.clock.now());
    }),
    pacer: createMemo(() => pacerDisplayOf(sources.snapshot()), undefined, { equals: sameData }),
    pacerMarkers: pacerMarkersMemo(sources),
    patient: () => sources.snapshot().context.patient,
    pacing: () => sources.snapshot().context.pacer.overlay,
    shockTimes: () => sources.snapshot().context.therapy.shockTimesMs,
    nowMs: createMemo(() => {
      sources.tick();
      return sources.snapshot().context.clock.now();
    }),
    highlightedField: createMemo(() => highlightOf(menu())),
    hooks: createMemo(() => sources.snapshot().context.hooks),
    ecg12: ecg12Memo(sources),
    ecg12Sources: ecg12SourcesOf(sources),
  };
}
