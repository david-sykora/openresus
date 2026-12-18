import { For } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { entryOf } from "../../lookup.js";
import { plainText } from "../../plain-text.js";
import { ScreenText } from "../ScreenText.js";
import { ECG12_DIALOG_THEME, SCREEN_THEME } from "../theme.js";
import { baselineOf } from "../typography.js";
import { ECG12_DIALOG } from "./ecg12-layout.js";

import type { Ecg12DialogDisplay, Ecg12DialogRowDisplay } from "../../machine/index.js";
import type { PixelRect } from "../geometry.js";
import type { Ecg12DialogPalette, PaletteName, ScreenPalette } from "../theme.js";
import type { Component } from "solid-js";

/** Props of {@link Ecg12Dialog}. */
export interface Ecg12DialogProps {
  readonly dialog: Ecg12DialogDisplay;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/** Props of {@link DialogRow}. */
interface DialogRowProps {
  readonly row: Ecg12DialogRowDisplay;
  readonly index: number;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/** The text of the value of a row: a catalogue text or the age in years. */
function valueText(row: Ecg12DialogRowDisplay, i18n: Translator): string {
  return row.value.kind === "text" ? plainText(i18n, row.value.textKey) : String(row.value.years);
}

/** How a row looks: in edit, highlighted or plain. */
function stateOf(row: Ecg12DialogRowDisplay): "edit" | "highlight" | "plain" {
  if (row.editing) {
    return "edit";
  }
  return row.highlighted ? "highlight" : "plain";
}

/** One row of the dialog: white (or `menuRow` in the dark palette), highlighted in `menuHighlight`, in edit in `menuEdit` (C3-L12-027). */
const DialogRow: Component<DialogRowProps> = (props) => {
  const screen = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  const dialog = (): Ecg12DialogPalette => entryOf(ECG12_DIALOG_THEME, props.palette);
  const rect = (): PixelRect => ECG12_DIALOG.rows.at(props.index) ?? ECG12_DIALOG.rows[0];
  const fill = (): string => {
    if (props.row.editing) {
      return screen().menuEdit;
    }
    return props.row.highlighted ? screen().menuHighlight : dialog().row;
  };
  const text = (): string => {
    if (props.row.editing) {
      return screen().menuEditText;
    }
    return props.row.highlighted ? screen().menuHighlightText : dialog().rowText;
  };
  const baseline = (): number => baselineOf(rect().y + ECG12_DIALOG.rowCapOffset, "text");
  return (
    <g data-testid="ecg12-dialog-row" data-row={props.row.id} data-state={stateOf(props.row)}>
      <rect x={rect().x} y={rect().y} width={rect().width} height={rect().height} fill={fill()} />
      <ScreenText textClass="text" x={ECG12_DIALOG.labelX} y={baseline()} fill={text()}>
        {plainText(props.i18n, props.row.labelKey)}
      </ScreenText>
      <ScreenText
        textClass="text"
        anchor="end"
        x={ECG12_DIALOG.valueRightX}
        y={baseline()}
        fill={text()}
      >
        {valueText(props.row, props.i18n)}
      </ScreenText>
    </g>
  );
};

/**
 * The patient dialog over the frozen grid (C3-L12-027): the window x 160..479, y 160..251 with a 1
 * px frame in `menuFrame`, the title bar y 160..183 in `configTitle` with `Patient` in white bold,
 * and the rows `Sex` and `Age` of 20 px.
 */
export const Ecg12Dialog: Component<Ecg12DialogProps> = (props) => {
  const screen = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  const dialog = (): Ecg12DialogPalette => entryOf(ECG12_DIALOG_THEME, props.palette);
  const { window: frame, titleBar } = ECG12_DIALOG;
  return (
    <g data-testid="ecg12-dialog">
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
        data-testid="ecg12-dialog-title-bar"
        x={titleBar.x}
        y={titleBar.y}
        width={titleBar.width}
        height={titleBar.height}
        fill={screen().configTitle}
      />
      <ScreenText
        textClass="dialogTitle"
        x={ECG12_DIALOG.titleX}
        y={baselineOf(ECG12_DIALOG.titleCapTop, "dialogTitle")}
        fill={dialog().titleText}
      >
        {plainText(props.i18n, props.dialog.titleKey)}
      </ScreenText>
      <For each={props.dialog.rows}>
        {(row, index) => (
          <DialogRow row={row} index={index()} palette={props.palette} i18n={props.i18n} />
        )}
      </For>
    </g>
  );
};
