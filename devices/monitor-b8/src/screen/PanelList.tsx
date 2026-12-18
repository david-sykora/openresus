import { For, Show } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { LIST_VISIBLE_ROWS } from "../menus/panel-list.js";
import { choiceLabel } from "./panel-control-support.js";
import {
  CONTROL_WIDTH,
  LIST_ROW_HEIGHT,
  LIST_ROW_TEXT_LEFT,
  SCROLL_ARROW_HEIGHT,
  SCROLL_BAR_WIDTH,
  SCROLL_GRIPS,
  controlBox,
  listBox,
} from "./panel-layout.js";
import { Triangle } from "./PanelSymbols.js";
import { ScreenText } from "./ScreenText.js";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";

import type { ChoiceControl } from "../menus/menu-definition.js";
import type { PanelState } from "../menus/panel-state.js";
import type { ScreenBox } from "./layout.js";
import type { Component } from "solid-js";

/** The size of the glyphs of the scroll arrows: a 12 x 7 px triangle (B8-SCR-086). */
const ARROW_GLYPH = { width: 12, height: 7 } as const;

/** Props of {@link PanelList}. */
export interface PanelListProps {
  readonly control: ChoiceControl;
  /** The rows of tabs of the page, which place the field. */
  readonly tabRows: number;
  /** The box of the field when it does not stand on the grid of the menu panel (the list `Gender`, B8-L12-024). */
  readonly field?: ScreenBox | undefined;
  readonly state: PanelState;
  readonly i18n: Translator;
}

/** The place of a visible row: 0 to 4. */
function placeOf(_unused: unknown, index: number): number {
  return index;
}

/** The first row of the capitals of the text of row `index` of the list. */
function rowCapTop(area: ScreenBox, index: number): number {
  return Math.round(
    area.top + index * LIST_ROW_HEIGHT + (LIST_ROW_HEIGHT - TYPE_CLASSES.list.capPx) / 2,
  );
}

/** Props of {@link ListRows}. */
interface ListRowsProps extends PanelListProps {
  readonly area: ScreenBox;
  readonly width: number;
}

/** The visible rows: `listText` on `listFill`, the highlighted one `listSelected` with white text (B8-SCR-086). */
const ListRows: Component<ListRowsProps> = (props) => {
  const places = (): readonly number[] =>
    Array.from({ length: Math.min(props.control.choices.length, LIST_VISIBLE_ROWS) }, placeOf);
  return (
    <For each={places()}>
      {(place, index) => {
        const row = (): number => props.state.scroll + place;
        return (
          <g
            data-testid="list-row"
            data-row={row()}
            data-selected={row() === props.state.highlight}
          >
            <rect
              x={props.area.left}
              y={props.area.top + index() * LIST_ROW_HEIGHT}
              width={props.width}
              height={LIST_ROW_HEIGHT}
              fill={
                row() === props.state.highlight ? SCREEN_THEME.listSelected : SCREEN_THEME.listFill
              }
            />
            <ScreenText
              typeClass="list"
              x={props.area.left + LIST_ROW_TEXT_LEFT}
              y={baselineOf(rowCapTop(props.area, index()), "list")}
              fill={row() === props.state.highlight ? SCREEN_THEME.menuText : SCREEN_THEME.listText}
            >
              {choiceLabel(props.i18n, props.control.choices.at(row()))}
            </ScreenText>
          </g>
        );
      }}
    </For>
  );
};

/** Props of {@link ScrollBar}. */
interface ScrollBarProps {
  readonly area: ScreenBox;
  readonly count: number;
  readonly scroll: number;
}

/** Props of {@link ScrollArrow}. */
interface ScrollArrowProps {
  readonly left: number;
  readonly top: number;
  readonly direction: "up" | "down";
}

/** An arrow button of the scroll bar: 44 x 44 px `buttonFill` with a white triangle (B8-SCR-086). */
const ScrollArrow: Component<ScrollArrowProps> = (props) => (
  <>
    <rect
      data-testid={`scroll-arrow-${props.direction}`}
      x={props.left}
      y={props.top}
      width={SCROLL_BAR_WIDTH}
      height={SCROLL_ARROW_HEIGHT}
      fill={SCREEN_THEME.buttonFill}
    />
    <Triangle
      x={props.left + (SCROLL_BAR_WIDTH - ARROW_GLYPH.width) / 2}
      y={props.top + (SCROLL_ARROW_HEIGHT - ARROW_GLYPH.height) / 2}
      width={ARROW_GLYPH.width}
      height={ARROW_GLYPH.height}
      direction={props.direction}
      colour={SCREEN_THEME.menuText}
    />
  </>
);

/** Props of {@link ThumbGrips}. */
interface ThumbGripsProps {
  readonly left: number;
  readonly top: number;
  readonly height: number;
}

/** The three horizontal grips of the scroll thumb: 1 px lines in `listFill`, centred in the thumb (B8-SCR-086, OQ-1431). */
const ThumbGrips: Component<ThumbGripsProps> = (props) => {
  const block = (): number =>
    (SCROLL_GRIPS.count - 1) * SCROLL_GRIPS.pitch + SCROLL_GRIPS.thickness;
  const first = (): number => props.top + Math.floor((props.height - block()) / 2);
  return (
    <For each={Array.from({ length: SCROLL_GRIPS.count }, placeOf)}>
      {(grip) => (
        <rect
          data-testid="scroll-grip"
          x={props.left + (SCROLL_BAR_WIDTH - SCROLL_GRIPS.length) / 2}
          y={first() + grip * SCROLL_GRIPS.pitch}
          width={SCROLL_GRIPS.length}
          height={SCROLL_GRIPS.thickness}
          fill={SCREEN_THEME.listFill}
        />
      )}
    </For>
  );
};

/** The 44 px scroll bar: a `listTrack` track, an up and a down arrow button and the gripped thumb (B8-SCR-086, OQ-1431). */
const ScrollBar: Component<ScrollBarProps> = (props) => {
  const left = (): number => props.area.left + CONTROL_WIDTH - SCROLL_BAR_WIDTH;
  const track = (): number => props.area.height - 2 * SCROLL_ARROW_HEIGHT;
  const thumb = (): number => Math.round((track() * LIST_VISIBLE_ROWS) / props.count);
  const thumbTop = (): number =>
    props.area.top +
    SCROLL_ARROW_HEIGHT +
    Math.round(((track() - thumb()) * props.scroll) / Math.max(1, props.count - LIST_VISIBLE_ROWS));
  return (
    <g data-testid="scroll-bar">
      <rect
        x={left()}
        y={props.area.top}
        width={SCROLL_BAR_WIDTH}
        height={props.area.height}
        fill={SCREEN_THEME.listTrack}
      />
      <ScrollArrow left={left()} top={props.area.top} direction="up" />
      <ScrollArrow
        left={left()}
        top={props.area.top + props.area.height - SCROLL_ARROW_HEIGHT}
        direction="down"
      />
      <rect
        data-testid="scroll-thumb"
        x={left()}
        y={thumbTop()}
        width={SCROLL_BAR_WIDTH}
        height={thumb()}
        fill={SCREEN_THEME.buttonFill}
      />
      <ThumbGrips left={left()} top={thumbTop()} height={thumb()} />
    </g>
  );
};

/**
 * The open drop-down list (B8-SCR-086): directly below the field, as wide, rows of 58 px with the
 * values at +12 in the type class `list`, `listText` on `listFill`, at most five rows visible; the
 * highlighted row (the current value, or where the knob moved it) is `listSelected` with white text.
 * A list of more than five values has a scroll bar at the right.
 */
export const PanelList: Component<PanelListProps> = (props) => {
  const count = (): number => props.control.choices.length;
  const area = (): ScreenBox =>
    listBox(
      props.field ?? controlBox(props.control, props.tabRows),
      Math.min(count(), LIST_VISIBLE_ROWS),
    );
  const scrolled = (): boolean => count() > LIST_VISIBLE_ROWS;
  return (
    <g data-testid="panel-list" data-rows={Math.min(count(), LIST_VISIBLE_ROWS)}>
      <ListRows
        {...props}
        area={area()}
        width={scrolled() ? CONTROL_WIDTH - SCROLL_BAR_WIDTH : CONTROL_WIDTH}
      />
      <Show when={scrolled()}>
        <ScrollBar area={area()} count={count()} scroll={props.state.scroll} />
      </Show>
    </g>
  );
};
