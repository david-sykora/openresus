// Not wired in 1.0: the full-screen panels serve backlog screens of `Options` (docs/ideas.md).
// Kept with their tests for that work.
import { For, Show } from "solid-js";

import { SCREEN_SURFACE } from "../layout.js";
import { FULL_PANEL, PANEL } from "../panel-layout.js";
import { ScreenText } from "../ScreenText.js";
import { MENU_COLOURS } from "../theme.js";

import type { Component } from "solid-js";

/** One row of a full-screen panel. */
export interface FullPanelRow {
  readonly label: string;
  readonly value: string | undefined;
}

/** Props of {@link FullScreenPanel}. */
export interface FullScreenPanelProps {
  readonly title: string;
  readonly rows: readonly FullPanelRow[];
  /** The footer, centred at the bottom; absent for none. */
  readonly footer: string | undefined;
}

/** Props of {@link FullPanelRowView}. */
interface FullPanelRowViewProps {
  readonly row: FullPanelRow;
  readonly column: FullPanelColumn;
  readonly top: number;
}

/** A column of the full-screen panel: left edge and width. */
interface FullPanelColumn {
  readonly x: number;
  readonly width: number;
}

const FullPanelRowView: Component<FullPanelRowViewProps> = (props) => (
  <>
    <rect
      x={props.column.x}
      y={props.top}
      width={props.column.width}
      height={FULL_PANEL.rowPitch}
      fill={MENU_COLOURS.body}
    />
    <rect
      x={props.column.x}
      y={props.top + FULL_PANEL.rowPitch - PANEL.rowLine}
      width={props.column.width}
      height={PANEL.rowLine}
      fill={MENU_COLOURS.rowLine}
    />
    <ScreenText
      textClass="menuItem"
      x={props.column.x + FULL_PANEL.textInset}
      y={props.top + FULL_PANEL.rowBaseline}
      fill={MENU_COLOURS.text}
    >
      {props.row.value === undefined ? props.row.label : `${props.row.label} ${props.row.value}`}
    </ScreenText>
  </>
);

/** Props of {@link FullPanelFrame}. */
interface FullPanelFrameProps {
  readonly title: string;
}

const FullPanelFrame: Component<FullPanelFrameProps> = (props) => (
  <>
    <rect
      x={0}
      y={0}
      width={SCREEN_SURFACE.width}
      height={SCREEN_SURFACE.height}
      fill={MENU_COLOURS.body}
    />
    <rect
      x={0}
      y={0}
      width={SCREEN_SURFACE.width}
      height={FULL_PANEL.titleBar}
      fill={MENU_COLOURS.titleBar}
    />
    <rect
      x={0}
      y={FULL_PANEL.titleBar}
      width={SCREEN_SURFACE.width}
      height={PANEL.titleRuleDark}
      fill={MENU_COLOURS.frame}
    />
    <ScreenText
      textClass="menuTitle"
      x={SCREEN_SURFACE.width / 2}
      y={PANEL.titleBaseline}
      anchor="middle"
      fill={MENU_COLOURS.titleText}
    >
      {props.title}
    </ScreenText>
  </>
);

/**
 * A full-screen panel (L15-SCR-130): covers the whole screen with the menu
 * frame and title bar, two columns of rows from y 64 with a 35 px pitch, the
 * left column filled first.
 */
export const FullScreenPanel: Component<FullScreenPanelProps> = (props) => {
  const leftCount = (): number => Math.ceil(props.rows.length / 2);
  return (
    <g data-testid="full-screen-panel">
      <FullPanelFrame title={props.title} />
      <For each={props.rows}>
        {(row, index) => (
          <FullPanelRowView
            row={row}
            column={index() >= leftCount() ? FULL_PANEL.rightColumn : FULL_PANEL.leftColumn}
            top={
              FULL_PANEL.rowTop +
              (index() >= leftCount() ? index() - leftCount() : index()) * FULL_PANEL.rowPitch
            }
          />
        )}
      </For>
      <Show when={props.footer}>
        {(footer) => (
          <ScreenText
            textClass="menuItem"
            x={SCREEN_SURFACE.width / 2}
            y={FULL_PANEL.footerBaseline}
            anchor="middle"
            fill={MENU_COLOURS.text}
          >
            {footer()}
          </ScreenText>
        )}
      </Show>
    </g>
  );
};
