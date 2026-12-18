import { For, Match, Show, Switch } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { messageText } from "../messages/message-text.js";
import { plainText } from "../plain-text.js";
import { viewKeyFocusId } from "../twelve-lead/twelve-lead-ids.js";
import { CAL_TEXT_ABOVE_BASELINE_PX } from "./field-layout.js";
import { PanelControl } from "./PanelControls.js";
import { ScreenText } from "./ScreenText.js";
import { BoxOutline, FocusOutline, PersonIcon } from "./Symbols.js";
import { SCREEN_THEME } from "./theme.js";
import { controlOfKey, keyValuesOf } from "./twelve-lead-controls.js";
import {
  BASELINE_FROM_TOP,
  CAL_BAR,
  CAL_TEXT_X,
  HEADER_ICON,
  LEAD_LABEL,
  MESSAGE_TEXT,
  MRN_LABEL,
  NAME_LABEL,
  PX_PER_MV,
  REPORT_FILTER,
  TRACE_CELLS,
  VIEW_BOX,
  VIEW_TITLE,
  VIEW_TITLE_LINE,
  WAVE_FRAME,
  WAVE_FRAME_PX,
  keyBoxOfSlot,
} from "./twelve-lead-layout.js";
import { SavedReportsPanel, SettingsPanel } from "./TwelveLeadPanels.js";
import { StillTraces } from "./TwelveLeadTraces.js";
import { baselineOf } from "./typography.js";

import type { TwelveLeadSources } from "../twelve-lead/twelve-lead-sources.js";
import type { TwelveLeadScreenView } from "../twelve-lead/twelve-lead-view.js";
import type { TraceCell } from "./twelve-lead-layout.js";
import type { Component } from "solid-js";

/** The title of the view in a state (B8-L12-007, B8-L12-023, B8-L12-024). */
function titleKeyOf(view: TwelveLeadScreenView): Parameters<Translator["t"]>[0] {
  switch (view.phase) {
    case "settings":
      return "device.monitorB8.twelveLead.title.settings";
    case "savedReports":
      return "device.monitorB8.twelveLead.title.savedReports";
    case "realTime":
    case "analysing":
    case "report":
      return "device.monitorB8.twelveLead.title.view";
  }
}

/** Props of the parts of the view. */
interface PartProps {
  readonly view: TwelveLeadScreenView;
  readonly focus: string | undefined;
  readonly i18n: Translator;
}

/** The title in white, its left ink edge at x 15, over the key column and the 2 px line under it; no title bar (B8-L12-007). */
const Title: Component<PartProps> = (props) => (
  <>
    <ScreenText
      typeClass="menuTitle"
      x={VIEW_TITLE.x}
      y={baselineOf(VIEW_TITLE.capTop, "menuTitle")}
      fill={SCREEN_THEME.menuText}
      testId="twelve-lead-title"
    >
      {plainText(props.i18n, titleKeyOf(props.view))}
    </ScreenText>
    <rect
      data-testid="twelve-lead-title-line"
      x={VIEW_TITLE_LINE.left}
      y={VIEW_TITLE_LINE.top}
      width={VIEW_TITLE_LINE.width}
      height={VIEW_TITLE_LINE.height}
      fill={SCREEN_THEME.panelLine}
    />
  </>
);

/** The keys of the open state in the key column, with the focus outline (B8-L12-009, B8-L12-017, B8-SCR-079). */
const Keys: Component<PartProps> = (props) => (
  <For each={props.view.keys}>
    {(key) => (
      <>
        <PanelControl
          control={controlOfKey(key)}
          tabRows={0}
          box={keyBoxOfSlot(key.slot)}
          values={keyValuesOf(props.view.keys)}
          listOpen={false}
          editing={false}
          focused={props.focus === viewKeyFocusId(key.id)}
          i18n={props.i18n}
        />
        <Show when={props.focus === viewKeyFocusId(key.id)}>
          <FocusOutline box={keyBoxOfSlot(key.slot)} colour={SCREEN_THEME.focus} />
        </Show>
      </>
    )}
  </For>
);

/** The header without an outline: the person icon, the labels `Name:` and `MRN:` without values (B8-L12-007, MD-9) and the message between them (B8-L12-012). */
const Header: Component<PartProps> = (props) => (
  <g data-testid="twelve-lead-header">
    <PersonIcon box={HEADER_ICON} colour={SCREEN_THEME.menuText} />
    <ScreenText
      typeClass="field"
      x={NAME_LABEL.x}
      y={baselineOf(NAME_LABEL.capTop, "field")}
      fill={SCREEN_THEME.menuText}
      testId="twelve-lead-name"
    >
      {plainText(props.i18n, "device.monitorB8.twelveLead.field.name")}
    </ScreenText>
    <ScreenText
      typeClass="field"
      x={MRN_LABEL.x}
      y={baselineOf(MRN_LABEL.capTop, "field")}
      fill={SCREEN_THEME.menuText}
      testId="twelve-lead-mrn"
    >
      {plainText(props.i18n, "device.monitorB8.twelveLead.field.mrn")}
    </ScreenText>
    <Show when={props.view.phase === "realTime" || props.view.phase === "analysing"}>
      <Show when={props.view.message}>
        {(key) => (
          <ScreenText
            typeClass="message"
            x={MESSAGE_TEXT.x}
            y={baselineOf(MESSAGE_TEXT.capTop, "message")}
            fill={SCREEN_THEME.menuText}
            testId="twelve-lead-message"
          >
            {messageText(key(), props.i18n)}
          </ScreenText>
        )}
      </Show>
    </Show>
  </g>
);

/** Props of {@link CellMarks}. */
interface CellMarksProps {
  readonly cell: TraceCell;
  readonly i18n: Translator;
}

/** The white lead label of a cell and, at the start of each row, the 1 mV bar with its text on the baseline (B8-L12-008, B8-SCR-029). */
const CellMarks: Component<CellMarksProps> = (props) => {
  const first = (): boolean => props.cell.column === 0;
  const baselineY = (): number => props.cell.box.top + BASELINE_FROM_TOP;
  return (
    <g data-testid="twelve-lead-cell" data-lead={props.cell.lead} data-kind={props.cell.kind}>
      <ScreenText
        typeClass="waveLabel"
        x={props.cell.box.left + LEAD_LABEL.x}
        y={baselineOf(props.cell.box.top + LEAD_LABEL.capTop, "waveLabel")}
        fill={SCREEN_THEME.menuText}
        testId="twelve-lead-label"
      >
        {props.cell.lead}
      </ScreenText>
      <Show when={first()}>
        <rect
          data-testid="twelve-lead-calibration"
          x={CAL_BAR.x}
          y={baselineY() - PX_PER_MV}
          width={CAL_BAR.width}
          height={PX_PER_MV}
          fill={SCREEN_THEME.calBar}
        />
        <ScreenText
          typeClass="waveSub"
          x={CAL_TEXT_X}
          y={baselineY() - CAL_TEXT_ABOVE_BASELINE_PX}
          fill={SCREEN_THEME.calBar}
          testId="twelve-lead-calibration-text"
        >
          {plainText(props.i18n, "device.monitorB8.screen.waveCalibration")}
        </ScreenText>
      </Show>
    </g>
  );
};

/** Props of {@link WaveformArea}. */
interface WaveformAreaProps extends PartProps {
  readonly sources: TwelveLeadSources;
}

/**
 * The waveform area: a light grey frame on black, the cells and rhythm rows with their lead labels
 * and `1 mV` bars (B8-L12-007, B8-L12-008), the traces that stand still in the analysis and the
 * report state, and in the report state `Diagnostic (0.56 - 150 Hz)` inside the frame (B8-L12-017).
 * The live traces are canvases over this.
 */
const WaveformArea: Component<WaveformAreaProps> = (props) => (
  <g data-testid="twelve-lead-area">
    <rect
      x={WAVE_FRAME.left}
      y={WAVE_FRAME.top}
      width={WAVE_FRAME.width}
      height={WAVE_FRAME.height}
      fill={SCREEN_THEME.background}
    />
    <BoxOutline box={WAVE_FRAME} colour={SCREEN_THEME.waveFrame} width={WAVE_FRAME_PX} />
    <For each={TRACE_CELLS}>{(cell) => <CellMarks cell={cell} i18n={props.i18n} />}</For>
    <Show when={props.view.phase === "analysing" || props.view.phase === "report"}>
      <StillTraces view={props.view} sources={props.sources} />
    </Show>
    <Show when={props.view.phase === "report"}>
      <ScreenText
        typeClass="field"
        anchor="middle"
        x={REPORT_FILTER.centreX}
        y={baselineOf(REPORT_FILTER.capTop, "field")}
        fill={SCREEN_THEME.calBar}
        testId="twelve-lead-report-filter"
      >
        {plainText(props.i18n, "device.monitorB8.twelveLead.reportFilter")}
      </ScreenText>
    </Show>
  </g>
);

/** Props of {@link TwelveLeadView}. */
export interface TwelveLeadViewProps extends PartProps {
  readonly sources: TwelveLeadSources;
}

/**
 * The 12-lead view (B8-L12-005 to B8-L12-024): over x 0..1279, y 108..856 in `panelFill`, the title,
 * the key column, and by state the header with the waveform area, the settings panel or the list of
 * saved reports. It draws the state of the view and sends nothing (UI-41).
 */
export const TwelveLeadView: Component<TwelveLeadViewProps> = (props) => (
  <g data-testid="twelve-lead-view" data-phase={props.view.phase}>
    <rect
      data-testid="twelve-lead-fill"
      x={VIEW_BOX.left}
      y={VIEW_BOX.top}
      width={VIEW_BOX.width}
      height={VIEW_BOX.height}
      fill={SCREEN_THEME.panelFill}
    />
    <Title {...props} />
    <Switch>
      <Match when={props.view.phase === "settings" ? props.view.settings : undefined}>
        {(draft) => (
          <SettingsPanel
            draft={draft()}
            required={props.view.patientDataRequired}
            focus={props.focus}
            i18n={props.i18n}
          />
        )}
      </Match>
      <Match when={props.view.phase === "savedReports"}>
        <SavedReportsPanel view={props.view} focus={props.focus} />
      </Match>
      <Match when={true}>
        <Header {...props} />
        <WaveformArea {...props} />
      </Match>
    </Switch>
    <Keys {...props} />
  </g>
);
