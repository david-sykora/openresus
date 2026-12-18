import { For } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { entryOf } from "../../lookup.js";
import { plainText } from "../../plain-text.js";
import { ScreenText } from "../ScreenText.js";
import { ECG12_DIALOG_THEME, SCREEN_THEME } from "../theme.js";
import { baselineOf } from "../typography.js";
import { ECG12_DESTINATION } from "./ecg12-layout.js";

import type { Ecg12DestinationDisplay, Ecg12DestinationRowDisplay } from "../../machine/index.js";
import type { Ecg12DialogPalette, PaletteName, ScreenPalette } from "../theme.js";
import type { Component } from "solid-js";

/** Props of {@link Ecg12DestinationDialog}. */
export interface Ecg12DestinationDialogProps {
  readonly dialog: Ecg12DestinationDisplay;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/** Props of the parts of the dialog. */
interface PartProps {
  readonly dialog: Ecg12DestinationDisplay;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/** The window, its frame and the title bar with the title. */
const Frame: Component<PartProps> = (props) => {
  const screen = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  const dialog = (): Ecg12DialogPalette => entryOf(ECG12_DIALOG_THEME, props.palette);
  const { window: frame, titleBar } = ECG12_DESTINATION;
  return (
    <>
      <rect
        x={frame.x}
        y={frame.y}
        width={frame.width}
        height={frame.height}
        fill={screen().menuFrame}
      />
      <rect
        x={frame.x + 1}
        y={frame.y + 1}
        width={frame.width - 2}
        height={frame.height - 2}
        fill={dialog().body}
      />
      <rect
        x={titleBar.x}
        y={titleBar.y}
        width={titleBar.width}
        height={titleBar.height}
        fill={screen().configTitle}
      />
      <ScreenText
        textClass="dialogTitle"
        x={ECG12_DESTINATION.titleX}
        y={baselineOf(ECG12_DESTINATION.titleCapTop, "dialogTitle")}
        fill={dialog().titleText}
      >
        {plainText(props.i18n, props.dialog.titleKey)}
      </ScreenText>
    </>
  );
};

/** The header row with `Name/destination` and `Type`. */
const Header: Component<PartProps> = (props) => {
  const dialog = (): Ecg12DialogPalette => entryOf(ECG12_DIALOG_THEME, props.palette);
  const { header } = ECG12_DESTINATION;
  const baseline = (): number => baselineOf(header.y + ECG12_DESTINATION.rowCapOffset, "text");
  return (
    <>
      <rect
        data-testid="ecg12-destination-header"
        x={header.x}
        y={header.y}
        width={header.width}
        height={header.height}
        fill={dialog().headerBar}
      />
      <ScreenText
        textClass="text"
        x={ECG12_DESTINATION.nameX}
        y={baseline()}
        fill={dialog().titleText}
      >
        {plainText(props.i18n, props.dialog.nameKey)}
      </ScreenText>
      <ScreenText
        textClass="text"
        anchor="end"
        x={ECG12_DESTINATION.typeRightX}
        y={baseline()}
        fill={dialog().titleText}
      >
        {plainText(props.i18n, props.dialog.typeKey)}
      </ScreenText>
    </>
  );
};

/** Props of {@link Row}. */
interface RowProps {
  readonly row: Ecg12DestinationRowDisplay;
  readonly index: number;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/** One destination: the name left and the type text right. */
const Row: Component<RowProps> = (props) => {
  const screen = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  const dialog = (): Ecg12DialogPalette => entryOf(ECG12_DIALOG_THEME, props.palette);
  const top = (): number => ECG12_DESTINATION.firstRowY + props.index * ECG12_DESTINATION.rowHeight;
  const baseline = (): number => baselineOf(top() + ECG12_DESTINATION.rowCapOffset, "text");
  const text = (): string =>
    props.row.highlighted ? screen().menuHighlightText : dialog().rowText;
  return (
    <g
      data-testid="ecg12-destination-row"
      data-state={props.row.highlighted ? "highlight" : "plain"}
    >
      <rect
        x={ECG12_DESTINATION.rowX}
        y={top()}
        width={ECG12_DESTINATION.rowWidth}
        height={ECG12_DESTINATION.rowHeight - 1}
        fill={props.row.highlighted ? screen().menuHighlight : dialog().row}
      />
      <ScreenText textClass="text" x={ECG12_DESTINATION.nameX} y={baseline()} fill={text()}>
        {props.row.name}
      </ScreenText>
      <ScreenText
        textClass="text"
        anchor="end"
        x={ECG12_DESTINATION.typeRightX}
        y={baseline()}
        fill={text()}
      >
        {plainText(props.i18n, props.row.kindKey)}
      </ScreenText>
    </g>
  );
};

/**
 * The destination dialog of `Send` (C3-TX-003, C3-TX-004, SC-238): a window over the frozen grid
 * with the title `Telemetry - Select destination`, the header `Name/destination` and `Type`, and
 * a row for each destination in view with the highlighted row in `menuHighlight`.
 */
export const Ecg12DestinationDialog: Component<Ecg12DestinationDialogProps> = (props) => (
  <g data-testid="ecg12-destination-dialog">
    <Frame {...props} />
    <Header {...props} />
    <For each={props.dialog.rows}>
      {(row, index) => <Row row={row} index={index()} palette={props.palette} i18n={props.i18n} />}
    </For>
  </g>
);
