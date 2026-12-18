import type { MonitorD3Mode } from "@openresus/protocol";

import {
  MAIN_BOTTOM,
  MAIN_TOP,
  PARAM_COLUMN_LEFT,
  PARAM_COLUMN_RIGHT,
  PARAM_SEPARATOR_X,
  WAVE_AREA_LEFT,
  WAVE_AREA_RIGHT,
  BOTTOM_SEPARATOR_Y,
  boxOf,
} from "./layout.js";
import { AUX_LABEL_CAP_OFFSET, LABEL_CAP_OFFSET } from "./wave-layout.js";

import type { Box } from "./layout.js";

/**
 * The layouts of the five arrangements of the main screen (D3-SCR-013 to D3-SCR-019): which rows,
 * blocks, windows and separators a mode shows. A pure function of the mode, `Monitor Para.`, the
 * waveform of wave 2 and whether a panel or a dialog is open; it knows nothing of the content.
 */

/** The waveform rows (D3-SCR-013, D3-SCR-015): `auxWave` is the row of the auxiliary parameter. */
export type RowId = "wave1" | "wave2" | "wave3" | "auxWave";

/** The parameter blocks (D3-SCR-013). */
export type BlockId = "ecgBlock" | "spo2Block" | "prBlock" | "co2Block" | "nibpBlock";

/** What a waveform row shows (D3-SCR-014): the first ECG, the second ECG, the pleth, the capnogram, or nothing. */
export type WaveKind = "ecg1" | "ecg2" | "pleth" | "co2" | "empty";

/** `Monitor Para.` (D3-SET-453). */
export type MonitorPara = "spo2" | "nibp" | "co2" | "off";

/** What the layout depends on. */
export interface LayoutInput {
  readonly mode: MonitorD3Mode;
  readonly monitorPara: MonitorPara;
  /** What wave 2 shows; the block of wave 2 in Pacer mode follows it (D3-SCR-018). */
  readonly wave2: WaveKind;
  /** A menu panel or a dialog is open (D3-SCR-019). */
  readonly panelOpen: boolean;
}

/** A waveform row: its box x 0..533 and the cap top of its label line. */
export interface RowSlot {
  readonly id: RowId;
  readonly box: Box;
  readonly labelCapTop: number;
}

/** A parameter block. */
export interface BlockSlot {
  readonly id: BlockId;
  readonly box: Box;
}

/** The therapy window (Manual Defib and AED) or the pacer window (Pacer). */
export interface WindowSlot {
  readonly kind: "therapy" | "pacer";
  readonly box: Box;
}

/** The layout of the main area and the separators of one arrangement. */
export interface ScreenLayout {
  readonly rows: readonly RowSlot[];
  readonly blocks: readonly BlockSlot[];
  readonly window: WindowSlot | undefined;
  /** The 1 px lines of the main area and the bottom separator, as boxes. */
  readonly separators: readonly Box[];
  /** The first row that a panel or dialog covers; nothing of the main area below it is drawn (D3-SCR-038). */
  readonly coveredFrom: number | undefined;
}

/** The first row of a panel or dialog (D3-SCR-019). */
export const PANEL_TOP = 191;

function row(id: RowId, top: number, bottom: number): RowSlot {
  const offset = id === "auxWave" ? AUX_LABEL_CAP_OFFSET : LABEL_CAP_OFFSET;
  return {
    id,
    box: boxOf(WAVE_AREA_LEFT, top, WAVE_AREA_RIGHT, bottom),
    labelCapTop: top + offset,
  };
}

function block(id: BlockId, left: number, top: number, right: number, bottom: number): BlockSlot {
  return { id, box: boxOf(left, top, right, bottom) };
}

/** The SpO2 block x 535..688 and the PR block x 690..799 (D3-SCR-013). */
function pairBlocks(top: number, bottom: number): readonly BlockSlot[] {
  return [
    block("spo2Block", PARAM_COLUMN_LEFT, top, 688, bottom),
    block("prBlock", 690, top, PARAM_COLUMN_RIGHT, bottom),
  ];
}

function wholeBlock(id: BlockId, top: number, bottom: number): BlockSlot {
  return block(id, PARAM_COLUMN_LEFT, top, PARAM_COLUMN_RIGHT, bottom);
}

/** The 1 px separator across the parameter column at a row (D3-SCR-010). */
function columnSeparator(y: number): Box {
  return boxOf(PARAM_COLUMN_LEFT, y, PARAM_COLUMN_RIGHT, y);
}

/** The 1 px vertical separator at x 534 beside the blocks of a run of rows (D3-SCR-008). */
function parameterSeparator(top: number, bottom: number): Box {
  return boxOf(PARAM_SEPARATOR_X, top, PARAM_SEPARATOR_X, bottom);
}

/** The 1 px line at x 689 between the SpO2 block and the PR block (D3-SCR-010). */
function pairSeparator(top: number, bottom: number): Box {
  return boxOf(689, top, 689, bottom);
}

const FULL_BOTTOM_SEPARATOR: Box = boxOf(
  0,
  BOTTOM_SEPARATOR_Y,
  PARAM_COLUMN_RIGHT,
  BOTTOM_SEPARATOR_Y,
);
const COLUMN_BOTTOM_SEPARATOR: Box = boxOf(
  PARAM_SEPARATOR_X,
  BOTTOM_SEPARATOR_Y,
  PARAM_COLUMN_RIGHT,
  BOTTOM_SEPARATOR_Y,
);

/** Monitor mode (D3-SCR-013). */
function monitorLayout(): ScreenLayout {
  return {
    rows: [row("wave1", MAIN_TOP, 175), row("wave2", 176, 305), row("wave3", 306, MAIN_BOTTOM)],
    blocks: [
      wholeBlock("ecgBlock", MAIN_TOP, 139),
      ...pairBlocks(141, 234),
      wholeBlock("co2Block", 236, 328),
      wholeBlock("nibpBlock", 330, MAIN_BOTTOM),
    ],
    window: undefined,
    separators: [
      parameterSeparator(MAIN_TOP, MAIN_BOTTOM),
      columnSeparator(140),
      pairSeparator(141, 234),
      columnSeparator(235),
      columnSeparator(329),
      FULL_BOTTOM_SEPARATOR,
    ],
    coveredFrom: undefined,
  };
}

/** The blocks of the auxiliary row of Manual Defib and AED, y 330..424 (D3-SCR-016). */
function auxBlocks(para: Exclude<MonitorPara, "off">): readonly BlockSlot[] {
  switch (para) {
    case "spo2":
      return pairBlocks(330, MAIN_BOTTOM);
    case "co2":
      return [wholeBlock("co2Block", 330, MAIN_BOTTOM)];
    case "nibp":
      return [wholeBlock("nibpBlock", 330, MAIN_BOTTOM)];
  }
}

/** Manual Defib and AED with an auxiliary parameter (D3-SCR-015). */
function therapyAuxLayout(para: Exclude<MonitorPara, "off">): ScreenLayout {
  return {
    rows: [row("wave1", MAIN_TOP, 161), row("auxWave", 330, MAIN_BOTTOM)],
    blocks: [wholeBlock("ecgBlock", MAIN_TOP, 161), ...auxBlocks(para)],
    window: { kind: "therapy", box: boxOf(0, 163, PARAM_COLUMN_RIGHT, 328) },
    separators: [
      parameterSeparator(MAIN_TOP, 162),
      columnSeparator(162),
      columnSeparator(329),
      parameterSeparator(330, MAIN_BOTTOM),
      ...(para === "spo2" ? [pairSeparator(330, MAIN_BOTTOM)] : []),
      COLUMN_BOTTOM_SEPARATOR,
    ],
    coveredFrom: undefined,
  };
}

/** Manual Defib and AED without an auxiliary row (D3-SCR-017). */
function therapyPlainLayout(): ScreenLayout {
  return {
    rows: [row("wave1", MAIN_TOP, 257)],
    blocks: [wholeBlock("ecgBlock", MAIN_TOP, 257)],
    window: { kind: "therapy", box: boxOf(0, 259, PARAM_COLUMN_RIGHT, MAIN_BOTTOM) },
    separators: [parameterSeparator(MAIN_TOP, 258), columnSeparator(258)],
    coveredFrom: undefined,
  };
}

/** Manual Defib and AED while a panel or a dialog is open: no window, no auxiliary row (D3-SCR-019). */
function therapyCoveredLayout(bottomSeparators: readonly Box[]): ScreenLayout {
  return {
    rows: [row("wave1", MAIN_TOP, PANEL_TOP - 1)],
    blocks: [wholeBlock("ecgBlock", MAIN_TOP, PANEL_TOP - 1)],
    window: undefined,
    separators: [parameterSeparator(MAIN_TOP, PANEL_TOP - 1), ...bottomSeparators],
    coveredFrom: PANEL_TOP,
  };
}

/** The block or blocks of wave 2 in Pacer mode, y 192..305 (D3-SCR-018, D3-ECG-245). */
function pacerBlocks(wave2: WaveKind): readonly BlockSlot[] {
  switch (wave2) {
    case "pleth":
      return pairBlocks(192, 305);
    case "co2":
      return [wholeBlock("co2Block", 192, 305)];
    case "ecg1":
    case "ecg2":
    case "empty":
      return [];
  }
}

/** Pacer mode (D3-SCR-018). */
function pacerLayout(wave2: WaveKind): ScreenLayout {
  return {
    rows: [row("wave1", MAIN_TOP, 175), row("wave2", 176, 305)],
    blocks: [wholeBlock("ecgBlock", MAIN_TOP, 190), ...pacerBlocks(wave2)],
    window: { kind: "pacer", box: boxOf(0, 307, PARAM_COLUMN_RIGHT, MAIN_BOTTOM) },
    separators: [
      parameterSeparator(MAIN_TOP, 306),
      columnSeparator(191),
      ...(wave2 === "pleth" ? [pairSeparator(192, 305)] : []),
      columnSeparator(306),
    ],
    coveredFrom: undefined,
  };
}

/** The layout with a panel or a dialog open: the rows and blocks above y 191 stay, the rest is covered. */
function covered(layout: ScreenLayout): ScreenLayout {
  return { ...layout, coveredFrom: PANEL_TOP };
}

/** Manual Defib and AED. */
function therapyLayoutOf(input: LayoutInput): ScreenLayout {
  const normal =
    input.monitorPara === "off" ? therapyPlainLayout() : therapyAuxLayout(input.monitorPara);
  if (!input.panelOpen) {
    return normal;
  }
  return therapyCoveredLayout(normal.separators.filter((box) => box.top === BOTTOM_SEPARATOR_Y));
}

/**
 * The layout of the main screen (D3-SCR-013 to D3-SCR-019): Monitor, Manual Defib and AED with or
 * without the auxiliary row, and Pacer. While a panel or a dialog is open Monitor and Pacer keep
 * their layout above y 191, Manual Defib and AED hide the therapy window and the auxiliary row
 * (D3-SCR-019).
 *
 * @param input - The mode, `Monitor Para.`, the waveform of wave 2 and whether a panel is open.
 * @returns The rows, blocks, window and separators.
 */
export function layoutOf(input: LayoutInput): ScreenLayout {
  switch (input.mode) {
    case "monitor":
      return input.panelOpen ? covered(monitorLayout()) : monitorLayout();
    case "pacer":
      return input.panelOpen ? covered(pacerLayout(input.wave2)) : pacerLayout(input.wave2);
    case "manual":
    case "aed":
      return therapyLayoutOf(input);
  }
}

/**
 * The rows a mode shows, whatever the panel (D3-SCR-013 to D3-SCR-018): `wave1` in every mode,
 * `wave2` in Monitor and Pacer, `wave3` in Monitor and `auxWave` in Manual Defib and AED with an
 * auxiliary parameter. The machine keeps the sweep origin of each of them (D3-SCR-118).
 *
 * @param mode - The mode.
 * @param monitorPara - `manual.monitorPara` in force.
 * @returns The ids of the rows.
 */
export function rowIdsOf(mode: MonitorD3Mode, monitorPara: MonitorPara): readonly RowId[] {
  return layoutOf({ mode, monitorPara, wave2: "pleth", panelOpen: false }).rows.map(
    (row) => row.id,
  );
}
