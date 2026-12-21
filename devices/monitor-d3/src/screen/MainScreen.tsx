import { For, createMemo } from "solid-js";

import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Translator } from "@openresus/i18n";
import type { Clock } from "@openresus/kernel";
import type { MonitorD3Mode } from "@openresus/protocol";

import { ecgChannelOf } from "../machine/ecg-selectors.js";
import { co2GateOf, plethGateOf } from "../machine/measurement-selectors.js";
import { BottomRow } from "./BottomRow.js";
import { BOTTOM_SEPARATOR_Y, MAIN_TOP, SCREEN_SURFACE } from "./layout.js";
import {
  blocksFor,
  bottomRowFor,
  layoutFor,
  aedWindowFor,
  manualWindowFor,
  rowsFor,
  screenModeOf,
  topRowFor,
  windowFor,
} from "./main-screen-model.js";
import { PANEL_TOP } from "./mode-layout.js";
import { cursorViewOf, dialogViewsFor, overlayOpenOf, panelViewFor } from "./overlay-model.js";
import { OverlayLayers } from "./OverlayLayers.js";
import { pacerWindowFor } from "./pacer-window-model.js";
import { ParameterBlock } from "./ParameterBlocks.js";
import styles from "./Screen.module.css";
import { BoxRect } from "./Shapes.js";
import { SweepLayer } from "./SweepLayer.js";
import { SCREEN_THEME } from "./theme.js";
import { TherapyContents } from "./TherapyContents.js";
import { TopRow } from "./TopRow.js";
import { WaveformLabels } from "./WaveformLabels.js";

import type { MachineSnapshot } from "../machine/selectors.js";
import type { Trace } from "../monitoring/ecg-trace.js";
import type { AedWindowView } from "./aed-window-model.js";
import type { BlockView } from "./block-model.js";
import type { DialogViewProps } from "./DialogFrame.js";
import type { EcgTraceSource } from "./ecg-sampler.js";
import type { Box } from "./layout.js";
import type { ManualWindowView } from "./manual-window-model.js";
import type { ScreenLayout } from "./mode-layout.js";
import type { CursorView } from "./overlay-model.js";
import type { PacerWindowView } from "./pacer-window-model.js";
import type { PaletteColours } from "./palette.js";
import type { PanelView } from "./panel-view.js";
import type { BottomRowView, TopRowView, WindowView } from "./screen-views.js";
import type { SignalSource } from "./signal-sampler.js";
import type { TherapyColours } from "./theme.js";
import type { RowView } from "./wave-rows.js";
import type { Accessor, Component, MemoOptions } from "solid-js";

/** Props of {@link MainScreen}. */
export interface MainScreenProps {
  readonly snapshot: Accessor<MachineSnapshot>;
  /** The clock time as the screen reads it: it changes at every whole second of the clock and of the runtime. */
  readonly tick: Accessor<number>;
  readonly clock: Clock;
  /** The palette in force (D3-SCR-085). */
  readonly colours: PaletteColours;
  /** The therapy colours of 07 and 08 in the palette in force; full colour by default. */
  readonly therapyColours?: TherapyColours;
  /** Overrides whether a menu panel or a dialog is open (D3-SCR-019); by default the state of the machine says it. */
  readonly panelOpen?: boolean;
  readonly scheduler?: FrameScheduler;
  readonly i18n: Translator;
}

/** Whether two values draw the same picture: the views are plain data, so the parts redraw only when what they show changes. */
function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** The separators of the main area (`lower` false) or of the bottom separator that no panel covers (`lower` true). */
function separatorsOf(layout: ScreenLayout, lower: boolean): readonly Box[] {
  return layout.separators.filter((box) => box.top >= BOTTOM_SEPARATOR_Y === lower);
}

/** Props of {@link Separators}. */
interface SeparatorsProps {
  readonly layout: ScreenLayout;
  /** `false` for the lines of the main area, `true` for the bottom separator that no panel covers. */
  readonly lower: boolean;
  readonly colour: string;
}

/** The 1 px lines of the layout as rectangles in `separator` (D3-SCR-007 to D3-SCR-010). */
const Separators: Component<SeparatorsProps> = (props) => (
  <For each={separatorsOf(props.layout, props.lower)}>
    {(box) => <BoxRect box={box} fill={props.colour} testId="separator" />}
  </For>
);

/** Props of {@link MainAreaCut}. */
interface MainAreaCutProps {
  readonly coveredFrom: number | undefined;
}

/** The clip that cuts the main area above the panel or dialog (D3-SCR-019, D3-SCR-038). */
const MainAreaCut: Component<MainAreaCutProps> = (props) => (
  <clipPath id="main-area-cut">
    <rect
      x={0}
      y={MAIN_TOP}
      width={SCREEN_SURFACE.width}
      height={(props.coveredFrom ?? PANEL_TOP) - MAIN_TOP}
      data-testid="main-area-cut"
    />
  </clipPath>
);

/** What the ECG rows read at every frame: the patient and the history of each row of the machine state (D3-ECG-027), as memos of it. */
function ecgTraceSourceOf(props: MainScreenProps): EcgTraceSource {
  const patient = createMemo(() => props.snapshot().context.patient);
  const trace1 = createMemo(() => ecgChannelOf(props.snapshot()).trace1);
  const trace2 = createMemo(() => ecgChannelOf(props.snapshot()).trace2);
  const pacing = createMemo(() => props.snapshot().context.pacer?.overlay);
  return {
    patient,
    trace: (row): Trace => (row === "ecg1" ? trace1() : trace2()),
    pacing,
    shocks: () => props.snapshot().context.therapy.shockTimesMs,
  };
}

/** What the pleth and capnogram rows read at every frame: the patient and the history of each row of the machine state (D3-SPO-004, D3-CO2-002), as memos of it. */
function signalSourceOf(props: MainScreenProps): SignalSource {
  const patient = createMemo(() => props.snapshot().context.patient);
  const pleth = createMemo(() => plethGateOf(props.snapshot()));
  const co2 = createMemo(() => co2GateOf(props.snapshot()));
  return { patient, gate: (row) => (row === "pleth" ? pleth() : co2()) };
}

/** What the main screen draws, as memos of the machine state, the tick and the language: a part redraws only when its picture changes. */
interface ScreenViews {
  readonly mode: Accessor<MonitorD3Mode>;
  readonly layout: Accessor<ScreenLayout>;
  readonly rows: Accessor<readonly RowView[]>;
  readonly blocks: Accessor<readonly BlockView[]>;
  readonly top: Accessor<TopRowView>;
  readonly bottom: Accessor<BottomRowView>;
  readonly window: Accessor<WindowView | undefined>;
  readonly manual: Accessor<ManualWindowView | undefined>;
  readonly aed: Accessor<AedWindowView | undefined>;
  readonly pacer: Accessor<PacerWindowView | undefined>;
  readonly cursor: Accessor<CursorView | undefined>;
  readonly panel: Accessor<PanelView | undefined>;
  readonly dialogs: Accessor<readonly Omit<DialogViewProps, "colours">[]>;
}

/** The memos of the two therapy windows: only the one of the mode in force has a view (06, 07, 08). */
function createTherapyViews(
  props: MainScreenProps,
  mode: Accessor<MonitorD3Mode>,
  window: Accessor<WindowView | undefined>,
  options: MemoOptions<unknown>,
): Pick<ScreenViews, "manual" | "aed" | "pacer"> {
  const manual = createMemo(
    () =>
      mode() === "manual"
        ? manualWindowFor(props.snapshot(), window() !== undefined, props.tick(), props.i18n)
        : undefined,
    undefined,
    options,
  );
  const aed = createMemo(
    () =>
      mode() === "aed"
        ? aedWindowFor(props.snapshot(), window() !== undefined, props.tick(), props.i18n)
        : undefined,
    undefined,
    options,
  );
  const pacer = createMemo(
    () =>
      mode() === "pacer"
        ? pacerWindowFor(props.snapshot(), window() !== undefined, props.tick(), props.i18n)
        : undefined,
    undefined,
    options,
  );
  return { manual, aed, pacer };
}

/** The views of the main screen from the selectors of the machine (UI-41). */
function createScreenViews(props: MainScreenProps): ScreenViews {
  const options = { equals: sameValue };
  const mode = createMemo(() => screenModeOf(props.snapshot()));
  const layout = createMemo(
    () => layoutFor(props.snapshot(), props.panelOpen ?? overlayOpenOf(props.snapshot())),
    undefined,
    options,
  );
  const rows = createMemo(
    () => rowsFor(props.snapshot(), layout(), props.i18n),
    undefined,
    options,
  );
  const blocks = createMemo(
    () => blocksFor(props.snapshot(), layout(), props.i18n, props.tick()),
    undefined,
    options,
  );
  const top = createMemo(
    () => topRowFor(props.snapshot(), props.tick(), props.i18n),
    undefined,
    options,
  );
  const bottom = createMemo(
    () => bottomRowFor(props.snapshot(), props.tick(), props.i18n),
    undefined,
    options,
  );
  const window = createMemo(() => windowFor(layout(), mode(), props.i18n), undefined, options);
  const { manual, aed, pacer } = createTherapyViews(props, mode, window, options);
  const cursor = createMemo(() => cursorViewOf(props.snapshot(), props.i18n), undefined, options);
  const panel = createMemo(() => panelViewFor(props.snapshot(), props.i18n), undefined, options);
  const dialogs = createMemo(
    () => dialogViewsFor(props.snapshot(), props.i18n),
    undefined,
    options,
  );
  return {
    mode,
    layout,
    rows,
    blocks,
    top,
    bottom,
    window,
    manual,
    aed,
    pacer,
    cursor,
    panel,
    dialogs,
  };
}

/**
 * The main screen of MonitorD3 (D3-SCR-006 to D3-SCR-058): the top row, the waveform rows with their
 * labels and sweeps, the parameter blocks, the therapy or pacer window of the mode and the bottom
 * row, in the palette in force. It renders selectors of the machine and the clock (UI-41): a
 * monitor that has measured nothing yet. A panel or dialog covers the main area from y 191
 * (D3-SCR-019): what lies under it is not drawn (D3-SCR-038) and the sweeps run on.
 */
export const MainScreen: Component<MainScreenProps> = (props) => {
  const views = createScreenViews(props);
  const ecgTrace = ecgTraceSourceOf(props);
  const signals = signalSourceOf(props);
  const coveredFrom = (): number | undefined => views.layout().coveredFrom;
  return (
    <>
      <svg
        class={styles["layer"]}
        width={SCREEN_SURFACE.width}
        height={SCREEN_SURFACE.height}
        viewBox={`0 0 ${String(SCREEN_SURFACE.width)} ${String(SCREEN_SURFACE.height)}`}
        data-testid="main-screen"
        data-mode={views.mode()}
      >
        <MainAreaCut coveredFrom={coveredFrom()} />
        <TopRow view={views.top()} colours={props.colours} />
        <g
          clip-path={coveredFrom() === undefined ? undefined : "url(#main-area-cut)"}
          data-testid="main-area"
          data-covered-from={coveredFrom()}
        >
          <Separators layout={views.layout()} lower={false} colour={props.colours.separator} />
          <WaveformLabels rows={views.rows()} colours={props.colours} />
          <For each={views.blocks()}>
            {(view) => <ParameterBlock view={view} colours={props.colours} />}
          </For>
          <TherapyContents
            manual={views.manual}
            aed={views.aed}
            pacer={views.pacer}
            window={views.window}
            colours={props.colours}
            therapy={props.therapyColours ?? SCREEN_THEME.therapy.fullColour}
          />
        </g>
        <Separators layout={views.layout()} lower colour={props.colours.separator} />
        <BottomRow view={views.bottom()} colours={props.colours} />
        <OverlayLayers
          cursor={views.cursor}
          panel={views.panel}
          dialogs={views.dialogs}
          colours={props.colours}
        />
      </svg>
      <SweepLayer
        views={views}
        colours={props.colours}
        clock={props.clock}
        height={coveredFrom() ?? SCREEN_SURFACE.height}
        ecg={ecgTrace}
        signals={signals}
        snapshot={props.snapshot}
        {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
      />
    </>
  );
};
