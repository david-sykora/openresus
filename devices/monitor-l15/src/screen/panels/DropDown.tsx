import { For, Show } from "solid-js";

import { DROP_DOWN, MENU_PANEL } from "../panel-layout.js";
import { ScreenText } from "../ScreenText.js";
import { MENU_COLOURS } from "../theme.js";

import type { Component } from "solid-js";

/** Props of {@link DropDown}. */
export interface DropDownProps {
  readonly entries: readonly string[];
  /** Index of the highlighted entry within all entries. */
  readonly highlighted: number;
  /** Index of the first visible entry; at most 7 entries are visible (L15-SCR-123). */
  readonly offset: number;
  /** Panel-local top of the list: the top of the selected row. */
  readonly top: number;
}

const MARKER = `M0,0 L${String(DROP_DOWN.markerWidth)},${String(DROP_DOWN.markerHeight / 2)} L0,${String(DROP_DOWN.markerHeight)} Z`;
const DOWN = `M0,0 L${String(DROP_DOWN.moreWidth)},0 L${String(DROP_DOWN.moreWidth / 2)},${String(DROP_DOWN.moreHeight)} Z`;
const UP = `M0,${String(DROP_DOWN.moreHeight)} L${String(DROP_DOWN.moreWidth)},${String(DROP_DOWN.moreHeight)} L${String(DROP_DOWN.moreWidth / 2)},0 Z`;

/** Props of {@link DropDownEntry}. */
interface DropDownEntryProps {
  readonly label: string;
  readonly top: number;
  readonly active: boolean;
}

const DropDownEntry: Component<DropDownEntryProps> = (props) => (
  <>
    <Show when={props.active}>
      <rect
        x={DROP_DOWN.x + DROP_DOWN.frame}
        y={props.top}
        width={DROP_DOWN.width - 2 * DROP_DOWN.frame}
        height={DROP_DOWN.entryPitch}
        fill={MENU_COLOURS.highlight}
        data-testid="drop-down-highlight"
      />
      <path
        d={MARKER}
        transform={`translate(${String(DROP_DOWN.markerX)} ${String(props.top + (DROP_DOWN.entryPitch - DROP_DOWN.markerHeight) / 2)})`}
        fill={MENU_COLOURS.highlightText}
      />
    </Show>
    <ScreenText
      textClass="menuItem"
      x={DROP_DOWN.textX}
      y={props.top + DROP_DOWN.textBaseline}
      fill={props.active ? MENU_COLOURS.highlightText : MENU_COLOURS.text}
    >
      {props.label}
    </ScreenText>
  </>
);

/**
 * A drop-down list over the value column (L15-SCR-123): white with a 2 px
 * black frame, entries of 28 px, the highlighted entry navy with white text and
 * a white triangle; a black triangle at the bottom right shows that more
 * entries follow (an up triangle when the list is scrolled to its end).
 */
export const DropDown: Component<DropDownProps> = (props) => {
  const visible = (): readonly string[] =>
    props.entries.slice(props.offset, props.offset + DROP_DOWN.maxVisible);
  const height = (): number => visible().length * DROP_DOWN.entryPitch + 2 * DROP_DOWN.frame;
  const moreBelow = (): boolean => props.offset + DROP_DOWN.maxVisible < props.entries.length;
  return (
    <g data-testid="drop-down">
      <rect
        x={DROP_DOWN.x}
        y={props.top}
        width={Math.min(DROP_DOWN.width, MENU_PANEL.width - DROP_DOWN.x)}
        height={height()}
        fill={MENU_COLOURS.selectedRow}
        stroke={MENU_COLOURS.frame}
        stroke-width={DROP_DOWN.frame}
      />
      <For each={visible()}>
        {(entry, index) => (
          <DropDownEntry
            label={entry}
            top={props.top + DROP_DOWN.frame + index() * DROP_DOWN.entryPitch}
            active={props.offset + index() === props.highlighted}
          />
        )}
      </For>
      <Show when={moreBelow() || props.offset > 0}>
        <path
          d={moreBelow() ? DOWN : UP}
          transform={`translate(${String(DROP_DOWN.x + DROP_DOWN.width - DROP_DOWN.moreRight - DROP_DOWN.moreWidth)} ${String(props.top + height() - DROP_DOWN.moreBottom - DROP_DOWN.moreHeight)})`}
          fill={MENU_COLOURS.frame}
          data-testid={moreBelow() ? "more-below" : "more-above"}
        />
      </Show>
    </g>
  );
};
