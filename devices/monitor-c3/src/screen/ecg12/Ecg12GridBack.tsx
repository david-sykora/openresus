import { For } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { entryOf } from "../../lookup.js";
import { plainText } from "../../plain-text.js";
import { ScreenText } from "../ScreenText.js";
import { SCREEN_THEME } from "../theme.js";
import { baselineOf } from "../typography.js";
import {
  ECG12_CELLS,
  ECG12_GRID_BASE,
  ECG12_LABEL_CAP_TOP,
  ECG12_LEAD_I_CELL,
  ECG12_MARK,
  ECG12_PX_PER_MV_AT_X1,
  ECG12_ROW_SEPARATORS,
  ECG12_STRIP,
} from "./ecg12-layout.js";

import type { Ecg12Gain } from "../../ecg12/index.js";
import type { PaletteName, ScreenPalette } from "../theme.js";
import type { Ecg12Cell } from "./ecg12-layout.js";
import type { Component } from "solid-js";

/** Props of {@link Ecg12GridBack}. */
export interface Ecg12GridBackProps {
  readonly palette: PaletteName;
  readonly i18n: Translator;
  /** The gain in force: it sets the height of the 1 mV mark (C3-L12-011). */
  readonly gain: Ecg12Gain;
}

/** Props of {@link OneMillivoltMark}. */
interface OneMillivoltMarkProps {
  readonly top: number;
  readonly colour: string;
  readonly label: string;
  readonly gain: Ecg12Gain;
}

/**
 * The 1 mV mark of the `I` cell (C3-L12-011): a 1 px line from x 5 to x 25, baseline at the cell row
 * +41, rising at x 10 and falling at x 20; 20 px per mV times the gain high, so 5, 10, 20 and 40
 * px; the label `1mV` under it.
 */
const OneMillivoltMark: Component<OneMillivoltMarkProps> = (props) => {
  const mark = ECG12_MARK;
  const base = (): number => props.top + mark.baselineY + 0.5;
  const high = (): number => base() - ECG12_PX_PER_MV_AT_X1 * props.gain;
  return (
    <g data-testid="ecg12-mark" data-height={ECG12_PX_PER_MV_AT_X1 * props.gain}>
      <polyline
        fill="none"
        stroke={props.colour}
        stroke-width="1"
        points={`${String(mark.left)},${String(base())} ${String(mark.rise + 0.5)},${String(base())} ${String(mark.rise + 0.5)},${String(high())} ${String(mark.fall + 0.5)},${String(high())} ${String(mark.fall + 0.5)},${String(base())} ${String(mark.right + 1)},${String(base())}`}
      />
      <ScreenText
        textClass="unit"
        x={mark.labelX}
        y={baselineOf(props.top + mark.labelCapTop, "unit")}
        fill={props.colour}
      >
        {props.label}
      </ScreenText>
    </g>
  );
};

/** Props of {@link CellBack}. */
interface CellBackProps {
  readonly cell: Ecg12Cell;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/** One cell: its fill in `background` and its lead label in `ecg` (C3-L12-009, C3-L12-010). */
const CellBack: Component<CellBackProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  return (
    <g data-testid="ecg12-cell" data-lead={props.cell.lead}>
      <rect
        x={props.cell.rect.x}
        y={props.cell.rect.y}
        width={props.cell.rect.width}
        height={props.cell.rect.height}
        fill={theme().background}
      />
      <ScreenText
        textClass="label"
        x={props.cell.labelX}
        y={baselineOf(props.cell.rect.y + ECG12_LABEL_CAP_TOP, "label")}
        fill={theme().ecg}
      >
        {plainText(props.i18n, props.cell.labelKey)}
      </ScreenText>
    </g>
  );
};

/**
 * The grid of the diagnostic ECG under the traces (C3-L12-009 to C3-L12-011): the separators of the
 * parameter row that stay, the frame and the dividers in `separator`, the twelve cells in
 * `background` with their lead labels in `ecg`, the strip above the band and the 1 mV mark of the `I`
 * cell.
 */
export const Ecg12GridBack: Component<Ecg12GridBackProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  return (
    <g data-testid="ecg12-grid">
      <For each={ECG12_ROW_SEPARATORS}>
        {(rect) => (
          <rect
            x={rect.x}
            y={rect.y}
            width={rect.width}
            height={rect.height}
            fill={theme().separator}
          />
        )}
      </For>
      <rect
        data-testid="ecg12-grid-base"
        x={ECG12_GRID_BASE.x}
        y={ECG12_GRID_BASE.y}
        width={ECG12_GRID_BASE.width}
        height={ECG12_GRID_BASE.height}
        fill={theme().separator}
      />
      <For each={ECG12_CELLS}>
        {(cell) => <CellBack cell={cell} palette={props.palette} i18n={props.i18n} />}
      </For>
      <rect
        data-testid="ecg12-strip"
        x={ECG12_STRIP.x}
        y={ECG12_STRIP.y}
        width={ECG12_STRIP.width}
        height={ECG12_STRIP.height}
        fill={theme().background}
      />
      <OneMillivoltMark
        top={ECG12_LEAD_I_CELL.rect.y}
        colour={theme().ecg}
        label={plainText(props.i18n, "device.monitorC3.curve.calibration")}
        gain={props.gain}
      />
    </g>
  );
};
