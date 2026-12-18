import { For, Show } from "solid-js";

import type { TranslationKey, Translator } from "@openresus/i18n";

import { findControl, pageOf, tabRowCount } from "../menus/menu-pages.js";
import { EXIT_FOCUS_ID, controlFocusId } from "../menus/panel-ids.js";
import { plainText } from "../plain-text.js";
import { labelLines } from "./label-lines.js";
import { Label } from "./Label.js";
import {
  BUTTON_LABEL_PITCH_PX,
  EXIT_KEY,
  FOOTER_LINE,
  HELP_AREA,
  PANEL_BOX,
  TITLE_BAR,
  TITLE_LEFT,
  TITLE_LINE,
  controlBox,
  tabRowOf,
} from "./panel-layout.js";
import { PanelControl } from "./PanelControls.js";
import { PanelList } from "./PanelList.js";
import { TabRow } from "./PanelTabs.js";
import { ScreenText } from "./ScreenText.js";
import { FocusOutline } from "./Symbols.js";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";

import type { ChoiceControl, MenuDefinition, PanelValues } from "../menus/menu-definition.js";
import type { PanelState } from "../menus/panel-state.js";
import type { Component } from "solid-js";

/** Props of {@link MenuPanel}. */
export interface MenuPanelProps {
  readonly menu: MenuDefinition;
  readonly state: PanelState;
  /** What the owner shows: the values of the controls and the ones whose function runs. */
  readonly values: PanelValues;
  /** The focus id; the element that has it gets the outline (B8-SCR-079). */
  readonly focus: string | undefined;
  readonly i18n: Translator;
}

/** The lines of the help text are 18 px apart; the exit key label has the pitch of a button (B8-SCR-076, OQ-1431). */
const FOOTER_LINE_PITCH_PX = 18;

/** The first row of the capitals of the first help line, below the top of the help area (B8-SCR-076, OQ-1431). */
const HELP_CAP_TOP = 884;

/** Props of {@link PanelTitle}. */
interface PanelTitleProps {
  readonly titleKey: TranslationKey;
  readonly i18n: Translator;
}

/** The title bar: `panelTitleFill` y 108..143, the title at x 20 and the 2 px line under it (B8-SCR-068). */
const PanelTitle: Component<PanelTitleProps> = (props) => (
  <>
    <rect
      x={TITLE_BAR.left}
      y={TITLE_BAR.top}
      width={TITLE_BAR.width}
      height={TITLE_BAR.height}
      fill={SCREEN_THEME.panelTitleFill}
    />
    <ScreenText
      typeClass="menuTitle"
      x={TITLE_LEFT}
      y={baselineOf(
        Math.round(TITLE_BAR.top + (TITLE_BAR.height - TYPE_CLASSES.menuTitle.capPx) / 2),
        "menuTitle",
      )}
      fill={SCREEN_THEME.menuText}
      testId="panel-title"
    >
      {plainText(props.i18n, props.titleKey)}
    </ScreenText>
    <rect
      x={TITLE_LINE.left}
      y={TITLE_LINE.top}
      width={TITLE_LINE.width}
      height={TITLE_LINE.height}
      fill={SCREEN_THEME.panelLine}
    />
  </>
);

/** Props of {@link PanelFooter}. */
interface PanelFooterProps {
  readonly helpKey: TranslationKey | undefined;
  /** `Previous Menu` in a submenu, `Close` in a top-level menu (B8-SCR-076). */
  readonly exit: "close" | "previousMenu";
  readonly focused: boolean;
  readonly i18n: Translator;
}

/** The footer: the 2 px line, the help text area (empty unless the owner gives a text) and the exit key (B8-SCR-076). */
const PanelFooter: Component<PanelFooterProps> = (props) => {
  const help = (): readonly string[] =>
    props.helpKey === undefined ? [] : plainText(props.i18n, props.helpKey).split("\n");
  const exitKey = (): TranslationKey =>
    props.exit === "close"
      ? "device.monitorB8.menu.exit.close"
      : "device.monitorB8.menu.exit.previousMenu";
  return (
    <>
      <rect
        x={FOOTER_LINE.left}
        y={FOOTER_LINE.top}
        width={FOOTER_LINE.width}
        height={FOOTER_LINE.height}
        fill={SCREEN_THEME.panelLine}
      />
      <g data-testid="help-area" data-empty={help().length === 0}>
        <For each={help()}>
          {(line, index) => (
            <ScreenText
              typeClass="field"
              x={HELP_AREA.left}
              y={baselineOf(HELP_CAP_TOP + index() * FOOTER_LINE_PITCH_PX, "field")}
              fill={SCREEN_THEME.menuText}
            >
              {line}
            </ScreenText>
          )}
        </For>
      </g>
      <g data-testid="panel-exit" data-exit={props.exit} data-focused={props.focused}>
        <rect
          x={EXIT_KEY.left}
          y={EXIT_KEY.top}
          width={EXIT_KEY.width}
          height={EXIT_KEY.height}
          fill={SCREEN_THEME.buttonFill}
        />
        <Label
          lines={labelLines(plainText(props.i18n, exitKey()), "button", EXIT_KEY.width)}
          typeClass="button"
          anchor="middle"
          x={EXIT_KEY.left + EXIT_KEY.width / 2}
          top={EXIT_KEY.top}
          height={EXIT_KEY.height}
          pitch={BUTTON_LABEL_PITCH_PX}
          fill={SCREEN_THEME.menuText}
        />
        <Show when={props.focused}>
          <FocusOutline box={EXIT_KEY} colour={SCREEN_THEME.focus} />
        </Show>
      </g>
    </>
  );
};

/** Props of {@link PanelTabs}. */
interface PanelTabsProps {
  readonly page: ReturnType<typeof pageOf>;
  /** The selected submenu tab. */
  readonly submenu: string | undefined;
  readonly focus: string | undefined;
  readonly i18n: Translator;
}

/** The rows of tabs of a page: the submenu tabs in the first row and the tabs in the next (B8-SCR-069, B8-SCR-070). */
const PanelTabs: Component<PanelTabsProps> = (props) => (
  <>
    <Show when={props.page.submenus.length > 0}>
      <TabRow
        level="submenu"
        tabs={props.page.submenus}
        selected={props.submenu}
        row={tabRowOf("submenu", props.page)}
        focus={props.focus}
        i18n={props.i18n}
      />
    </Show>
    <Show when={props.page.tabs.length > 0}>
      <TabRow
        level="tab"
        tabs={props.page.tabs}
        selected={props.page.selectedTab?.id}
        row={tabRowOf("tab", props.page)}
        focus={props.focus}
        i18n={props.i18n}
      />
    </Show>
  </>
);

/** The control whose drop-down list is open, `undefined` in PANEL and EDIT. */
function openListOf(menu: MenuDefinition, state: PanelState): ChoiceControl | undefined {
  const control = state.mode === "list" ? findControl(menu, state, state.control) : undefined;
  return control?.kind === "list" ? control : undefined;
}

/**
 * The menu panel (B8-SCR-052, B8-SCR-068 to B8-SCR-076): the body in `panelFill` over x 6..639,
 * y 108..955, the title bar, one or two rows of tabs, the controls of the selected page, the
 * footer, the open drop-down list and the focus outline. It draws the panel state and sends
 * nothing (UI-41).
 */
export const MenuPanel: Component<MenuPanelProps> = (props) => {
  const page = (): ReturnType<typeof pageOf> => pageOf(props.menu, props.state);
  const tabRows = (): number => tabRowCount(page());
  const highlightedRow = (): string | undefined =>
    page().controls.find((control) => props.focus === controlFocusId(control.id))?.rowId;
  return (
    <g data-testid="menu-panel" data-menu={props.menu.id} data-mode={props.state.mode}>
      <rect
        x={PANEL_BOX.left}
        y={PANEL_BOX.top}
        width={PANEL_BOX.width}
        height={PANEL_BOX.height}
        fill={SCREEN_THEME.panelFill}
      />
      <PanelTitle titleKey={props.menu.titleKey} i18n={props.i18n} />
      <PanelTabs
        page={page()}
        submenu={props.state.submenu}
        focus={props.focus}
        i18n={props.i18n}
      />
      <For each={page().controls}>
        {(control) => (
          <>
            <PanelControl
              control={control}
              tabRows={tabRows()}
              values={props.values}
              listOpen={props.state.mode === "list" && props.state.control === control.id}
              editing={props.state.mode === "edit" && props.state.control === control.id}
              focused={props.focus === controlFocusId(control.id)}
              highlightedRow={highlightedRow()}
              i18n={props.i18n}
            />
            <Show
              when={
                props.focus === controlFocusId(control.id) &&
                !(props.state.mode === "list" && props.state.control === control.id)
              }
            >
              <FocusOutline box={controlBox(control, tabRows())} colour={SCREEN_THEME.focus} />
            </Show>
          </>
        )}
      </For>
      <PanelFooter
        helpKey={props.menu.helpKey}
        exit={props.state.parent === undefined ? "close" : "previousMenu"}
        focused={props.focus === EXIT_FOCUS_ID}
        i18n={props.i18n}
      />
      <Show when={openListOf(props.menu, props.state)}>
        {(list) => (
          <PanelList control={list()} tabRows={tabRows()} state={props.state} i18n={props.i18n} />
        )}
      </Show>
    </g>
  );
};
