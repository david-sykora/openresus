import { For, Show } from "solid-js";

import { LABEL_VALUE_LIST, PANEL } from "../panel-layout.js";
import { ScreenText } from "../ScreenText.js";
import { MENU_COLOURS } from "../theme.js";
import { PanelRow } from "./PanelRow.js";
import { ValueBar } from "./ValueBar.js";

import type { Component } from "solid-js";

/** One row of a label / value list. */
export interface LabelValueRow {
  readonly label: string;
  /** The value; `undefined` for an action row, which uses the left column only. */
  readonly value: string | undefined;
  /** The step of a value bar in place of the text (L15-SCR-124); `undefined` for a row without a bar. */
  readonly bar?: number | undefined;
  /** The row is drawn in the grey of a row that cannot be selected (L15-REP-021, OQ-379). */
  readonly disabled?: boolean | undefined;
}

/** Props of {@link LabelValueList}. */
export interface LabelValueListProps {
  readonly rows: readonly LabelValueRow[];
  /** Index of the selected row; `undefined` for none. */
  readonly selected: number | undefined;
  /** The selected value can be changed: the black marker is drawn (L15-SCR-122). */
  readonly editable: boolean;
}

const MARKER_PATH = `M0,0 L${String(LABEL_VALUE_LIST.marker.width)},${String(LABEL_VALUE_LIST.marker.height / 2)} L0,${String(LABEL_VALUE_LIST.marker.height)} Z`;
const ROW_WIDTH = PANEL.rightColumn.x + PANEL.rightColumn.width - PANEL.leftColumn.x;

/** Whether the row has a value column: a text or a value bar (an action row has neither). */
function hasValue(row: LabelValueRow): boolean {
  return row.value !== undefined || row.bar !== undefined;
}

/** The text colour of a row: grey while it cannot be selected. */
function rowTextColour(row: LabelValueRow): string {
  return row.disabled === true ? MENU_COLOURS.disabledText : MENU_COLOURS.text;
}

/**
 * A list of labels and values (L15-SCR-122): labels in the left column, values
 * at x 265, a 1 px divider at x 237; the selected row is white with a black
 * frame and an editable value gets a black triangle.
 */
export const LabelValueList: Component<LabelValueListProps> = (props) => (
  <g data-testid="label-value-list">
    <For each={props.rows}>
      {(row, index) => {
        const top = (): number => PANEL.rowTop + index() * PANEL.rowPitch;
        return (
          <>
            <PanelRow
              x={PANEL.leftColumn.x}
              y={top()}
              width={ROW_WIDTH}
              height={PANEL.rowPitch}
              selected={props.selected === index()}
            />
            <ScreenText
              textClass="menuItem"
              x={PANEL.leftColumn.x + LABEL_VALUE_LIST.labelInset}
              y={top() + PANEL.rowBaseline}
              fill={rowTextColour(row)}
            >
              {row.label}
            </ScreenText>
            <Show when={hasValue(row)}>
              <rect
                x={LABEL_VALUE_LIST.dividerX}
                y={top()}
                width={PANEL.rowLine}
                height={PANEL.rowPitch}
                fill={MENU_COLOURS.rowLine}
              />
            </Show>
            <Show when={row.value}>
              {(value) => (
                <ScreenText
                  textClass="menuItem"
                  x={LABEL_VALUE_LIST.valueX}
                  y={top() + PANEL.rowBaseline}
                  fill={rowTextColour(row)}
                >
                  {value()}
                </ScreenText>
              )}
            </Show>
            <Show when={row.bar !== undefined}>
              <ValueBar value={row.bar ?? 0} bottom={top() + PANEL.rowPitch} />
            </Show>
            <Show when={props.editable && props.selected === index() && hasValue(row)}>
              <path
                d={MARKER_PATH}
                transform={`translate(${String(LABEL_VALUE_LIST.marker.x)} ${String(top() + LABEL_VALUE_LIST.marker.offsetY)})`}
                fill={MENU_COLOURS.frame}
                data-testid="edit-marker"
              />
            </Show>
          </>
        );
      }}
    </For>
  </g>
);
