import { For, Show } from "solid-js";

import type { TranslationKey, Translator } from "@openresus/i18n";

import { tabFocusId } from "../menus/panel-ids.js";
import { plainText } from "../plain-text.js";
import { labelLines } from "./label-lines.js";
import { Label } from "./Label.js";
import {
  DISABLED_OUTLINE_PX,
  GROUP_OUTLINE_PX,
  TAB_LABEL_MARGIN_PX,
  TAB_LINE_HEIGHT,
  TAB_ROW_LEFT,
  TAB_ROW_WIDTH,
  TAB_SEPARATOR,
  groupBox,
  tabBox,
} from "./panel-layout.js";
import { BoxOutline, FocusOutline } from "./Symbols.js";
import { SCREEN_THEME } from "./theme.js";

import type { TabLevel } from "../menus/panel-events.js";
import type { ScreenBox } from "./layout.js";
import type { TabRowBox } from "./panel-layout.js";
import type { Component } from "solid-js";

/** The lines of a tab label are 20 px apart, as in a key (B8-SCR-069, B8-SCR-063). */
const TAB_LINE_PITCH_PX = 20;

/** The id and label of a tab of a row. */
export interface TabLabel {
  readonly id: string;
  readonly labelKey: TranslationKey;
  /** `false` for a disabled tab: label in `textDisabled` and a 1 px outline in `buttonFill` (B8-SCR-075, OQ-1434). */
  readonly enabled: boolean;
}

/** Props of {@link TabRow}. */
interface TabRowProps {
  readonly level: TabLevel;
  readonly tabs: readonly TabLabel[];
  readonly selected: string | undefined;
  readonly row: TabRowBox;
  readonly focus: string | undefined;
  readonly i18n: Translator;
}

/** Whether a separator stands left of tab `index`: neither it nor its left neighbour is the selected one (B8-SCR-069). */
function hasSeparator(
  tabs: readonly TabLabel[],
  selected: string | undefined,
  index: number,
): boolean {
  const left = index === 0 ? undefined : tabs.at(index - 1);
  const right = tabs.at(index);
  return left !== undefined && right !== undefined && left.id !== selected && right.id !== selected;
}

/** The indices of the tabs that have a separator on their left edge. */
function separatorIndices(
  tabs: readonly TabLabel[],
  selected: string | undefined,
): readonly number[] {
  return tabs.flatMap((_tab, index) => (hasSeparator(tabs, selected, index) ? [index] : []));
}

/** Props of {@link TabView}. */
interface TabViewProps {
  readonly level: TabLevel;
  readonly tab: TabLabel;
  readonly box: ScreenBox;
  readonly selected: boolean;
  readonly focused: boolean;
  readonly i18n: Translator;
}

/** One tab: the outline of a disabled one, the fill of the selected one and the label (B8-SCR-069, B8-SCR-075). */
const TabView: Component<TabViewProps> = (props) => (
  <g
    data-testid="panel-tab"
    data-level={props.level}
    data-id={props.tab.id}
    data-selected={props.selected}
    data-enabled={props.tab.enabled}
    data-focused={props.focused}
  >
    <Show when={!props.tab.enabled}>
      <BoxOutline box={props.box} colour={SCREEN_THEME.buttonFill} width={DISABLED_OUTLINE_PX} />
    </Show>
    <Show when={props.selected}>
      <rect
        x={props.box.left}
        y={props.box.top}
        width={props.box.width}
        height={props.box.height}
        fill={SCREEN_THEME.tabSelected}
      />
    </Show>
    <Label
      lines={labelLines(
        plainText(props.i18n, props.tab.labelKey),
        "tab",
        props.box.width - 2 * TAB_LABEL_MARGIN_PX,
      )}
      typeClass="tab"
      anchor="middle"
      x={props.box.left + props.box.width / 2}
      top={props.box.top}
      height={props.box.height}
      pitch={TAB_LINE_PITCH_PX}
      fill={props.tab.enabled ? SCREEN_THEME.menuText : SCREEN_THEME.textDisabled}
    />
  </g>
);

/** Props of {@link RowFrame}. */
interface RowFrameProps {
  readonly row: TabRowBox;
  readonly count: number;
}

/** What closes a row: the 2 px line under the first row, or the 1 px outline of the inset group (B8-SCR-069, B8-SCR-070). */
const RowFrame: Component<RowFrameProps> = (props) => (
  <Show
    when={props.row.group}
    fallback={
      <rect
        x={TAB_ROW_LEFT}
        y={props.row.lineTop}
        width={TAB_ROW_WIDTH}
        height={TAB_LINE_HEIGHT}
        fill={SCREEN_THEME.panelLine}
      />
    }
  >
    <BoxOutline
      box={groupBox(props.row, props.count)}
      colour={SCREEN_THEME.panelLine}
      width={GROUP_OUTLINE_PX}
    />
  </Show>
);

/** One row of tabs: the tabs, the separators between unselected ones, the line or outline, and the focus outline on top (B8-SCR-069, B8-SCR-070, B8-SCR-079). */
export const TabRow: Component<TabRowProps> = (props) => (
  <g data-testid="tab-row" data-level={props.level}>
    <For each={props.tabs}>
      {(tab, index) => (
        <TabView
          level={props.level}
          tab={tab}
          box={tabBox(props.row, props.tabs.length, index())}
          selected={tab.id === props.selected}
          focused={props.focus === tabFocusId(props.level, tab.id)}
          i18n={props.i18n}
        />
      )}
    </For>
    <For each={separatorIndices(props.tabs, props.selected)}>
      {(index) => (
        <rect
          data-testid="tab-separator"
          x={tabBox(props.row, props.tabs.length, index).left}
          y={props.row.top + Math.round((props.row.height - TAB_SEPARATOR.height) / 2)}
          width={TAB_SEPARATOR.width}
          height={TAB_SEPARATOR.height}
          fill={SCREEN_THEME.panelLine}
        />
      )}
    </For>
    <RowFrame row={props.row} count={props.tabs.length} />
    <For each={props.tabs.filter((tab) => props.focus === tabFocusId(props.level, tab.id))}>
      {(tab) => (
        <FocusOutline
          box={tabBox(props.row, props.tabs.length, props.tabs.indexOf(tab))}
          colour={SCREEN_THEME.focus}
        />
      )}
    </For>
  </g>
);
