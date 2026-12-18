import { For } from "solid-js";

import { SHEET_SIZE } from "./sheet-geometry.js";
import { SHEET_COLOURS, SHEET_FONT_SIZE_PX, SHEET_STROKES } from "./sheet-theme.js";

import type { CellDrawing, ColumnMark } from "./sheet-drawing.js";
import type { GridPaths } from "./sheet-geometry.js";
import type { Component } from "solid-js";

/** Gap between two texts of the header line, in px. */
const HEADER_GAP_PX = 36;

/** Left edge and baseline of the header line, in px from the top left corner of the sheet. */
const HEADER_X = 20;
const HEADER_BASELINE_Y = 54;

/** Props of {@link SheetPaper}. */
export interface SheetPaperProps {
  /** The grid lines. */
  readonly grid: GridPaths;
}

/** The white paper with the 1 mm and 5 mm grid (TL-04). */
export const SheetPaper: Component<SheetPaperProps> = (props) => (
  <>
    <rect width={SHEET_SIZE.width} height={SHEET_SIZE.height} fill={SHEET_COLOURS.paper} />
    <path
      d={props.grid.minor}
      fill="none"
      stroke={SHEET_COLOURS.gridMinor}
      stroke-width={SHEET_STROKES.gridMinor}
      shape-rendering="crispEdges"
    />
    <path
      d={props.grid.major}
      fill="none"
      stroke={SHEET_COLOURS.gridMajor}
      stroke-width={SHEET_STROKES.gridMajor}
      shape-rendering="crispEdges"
    />
  </>
);

/** Props of {@link SheetHeaderLine}. */
export interface SheetHeaderLineProps {
  /** The texts, left to right. */
  readonly texts: readonly string[];
}

/** The header line above the grid: the texts of TL-06 in one line. */
export const SheetHeaderLine: Component<SheetHeaderLineProps> = (props) => (
  <text
    x={HEADER_X}
    y={HEADER_BASELINE_Y}
    font-size={String(SHEET_FONT_SIZE_PX)}
    fill={SHEET_COLOURS.ink}
  >
    <For each={props.texts}>
      {(text, index) => <tspan dx={index() === 0 ? 0 : HEADER_GAP_PX}>{text}</tspan>}
    </For>
  </text>
);

/** Props of {@link SheetMarks}. */
export interface SheetMarksProps {
  /** The calibration pulse paths, one per row. */
  readonly calibrations: readonly string[];
  /** The marks between the columns. */
  readonly columnMarks: readonly ColumnMark[];
}

/** The calibration pulse of every row and the short marks between the columns (TL-05). */
export const SheetMarks: Component<SheetMarksProps> = (props) => (
  <>
    <For each={props.calibrations}>
      {(path) => (
        <path
          d={path}
          fill="none"
          stroke={SHEET_COLOURS.ink}
          stroke-width={SHEET_STROKES.trace}
          stroke-linejoin="round"
        />
      )}
    </For>
    <For each={props.columnMarks}>
      {(mark) => (
        <line
          x1={mark.x}
          x2={mark.x}
          y1={mark.y1}
          y2={mark.y2}
          stroke={SHEET_COLOURS.ink}
          stroke-width={SHEET_STROKES.trace}
        />
      )}
    </For>
  </>
);

/** Props of {@link SheetCellView}. */
export interface SheetCellViewProps {
  /** What the cell shows. */
  readonly cell: CellDrawing;
}

/** One cell: its trace in black, the dashed baseline where the lead was off (TL-08) and its label. */
export const SheetCellView: Component<SheetCellViewProps> = (props) => (
  <g data-lead={props.cell.lead} data-row={props.cell.row}>
    <For each={props.cell.traces}>
      {(path) => (
        <path
          d={path}
          fill="none"
          stroke={SHEET_COLOURS.ink}
          stroke-width={SHEET_STROKES.trace}
          stroke-linejoin="round"
        />
      )}
    </For>
    <For each={props.cell.dashes}>
      {(line) => (
        <line
          data-dashed="true"
          x1={line.x1}
          x2={line.x2}
          y1={line.y}
          y2={line.y}
          stroke={SHEET_COLOURS.ink}
          stroke-width={SHEET_STROKES.dashed}
          stroke-dasharray={`${String(SHEET_STROKES.dash)} ${String(SHEET_STROKES.dash)}`}
        />
      )}
    </For>
    <text
      x={props.cell.labelX}
      y={props.cell.labelY}
      font-size={String(SHEET_FONT_SIZE_PX)}
      fill={SHEET_COLOURS.ink}
    >
      {props.cell.lead}
    </text>
  </g>
);
