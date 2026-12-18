import { For } from "solid-js";

import { CONFIRM_DIALOG, MENU_PANEL, PANEL } from "../panel-layout.js";
import { ScreenText } from "../ScreenText.js";
import { MENU_COLOURS } from "../theme.js";
import { MenuPanel } from "./MenuPanel.js";

import type { TextStyleId } from "../typography.js";
import type { Component } from "solid-js";

/** Which button is selected. */
export type DialogButton = "yes" | "no";

/** Where the body lines and the footer of a {@link ConfirmDialog} sit, and the text class they use. */
export interface ConfirmPlacement {
  readonly textClass: TextStyleId;
  readonly firstLineBaseline: number;
  readonly footerBaseline: number;
}

/** The placement of the dialogs of the options (L15-SCR-127): 25 px lines. */
const DEFAULT_PLACEMENT: ConfirmPlacement = {
  textClass: "menuItem",
  firstLineBaseline: CONFIRM_DIALOG.firstLineBaseline,
  footerBaseline: CONFIRM_DIALOG.footerBaseline,
};

/** Props of {@link ConfirmDialog}. */
export interface ConfirmDialogProps {
  readonly title: string;
  /** The centred body lines (25 px, white). */
  readonly lines: readonly string[];
  readonly yes: string;
  readonly no: string;
  /** The selected button: white with a 2 px frame; the other is grey with a 1 px border. */
  readonly selected: DialogButton;
  /** The footer, for example `Push Speed Dial to confirm`. */
  readonly footer: string;
  /** The placement of the lines and the footer; the 25 px layout of the options by default. */
  readonly placement?: ConfirmPlacement;
}

/** Props of {@link DialogButtonBox}. */
interface DialogButtonBoxProps {
  readonly x: number;
  readonly width: number;
  readonly label: string;
  readonly selected: boolean;
}

const DialogButtonBox: Component<DialogButtonBoxProps> = (props) => (
  <g data-testid="dialog-button" data-selected={props.selected ? "true" : "false"}>
    <rect
      x={props.x}
      y={CONFIRM_DIALOG.buttonY}
      width={props.width}
      height={CONFIRM_DIALOG.buttonHeight}
      fill={props.selected ? MENU_COLOURS.selectedRow : MENU_COLOURS.buttonGrey}
      stroke={MENU_COLOURS.frame}
      stroke-width={props.selected ? PANEL.frame : PANEL.rowLine}
    />
    <ScreenText
      textClass="menuItem"
      x={props.x + props.width / 2}
      y={CONFIRM_DIALOG.buttonY + CONFIRM_DIALOG.buttonBaseline}
      anchor="middle"
      fill={MENU_COLOURS.text}
    >
      {props.label}
    </ScreenText>
  </g>
);

/**
 * The confirmation dialog (L15-SCR-127): menu frame and title, the confirmation
 * body, centred lines, the buttons `Yes` and `No` and the footer.
 */
export const ConfirmDialog: Component<ConfirmDialogProps> = (props) => {
  const placement = (): ConfirmPlacement => props.placement ?? DEFAULT_PLACEMENT;
  return (
    <MenuPanel title={props.title} body={MENU_COLOURS.confirmBody}>
      <For each={props.lines}>
        {(line, index) => (
          <ScreenText
            textClass={placement().textClass}
            x={MENU_PANEL.width / 2}
            y={placement().firstLineBaseline + index() * CONFIRM_DIALOG.linePitch}
            anchor="middle"
            fill={MENU_COLOURS.highlightText}
          >
            {line}
          </ScreenText>
        )}
      </For>
      <DialogButtonBox
        x={CONFIRM_DIALOG.yesX}
        width={CONFIRM_DIALOG.yesWidth}
        label={props.yes}
        selected={props.selected === "yes"}
      />
      <DialogButtonBox
        x={CONFIRM_DIALOG.noX}
        width={CONFIRM_DIALOG.noWidth}
        label={props.no}
        selected={props.selected === "no"}
      />
      <ScreenText
        textClass={placement().textClass}
        x={MENU_PANEL.width / 2}
        y={placement().footerBaseline}
        anchor="middle"
        fill={MENU_COLOURS.highlightText}
      >
        {props.footer}
      </ScreenText>
    </MenuPanel>
  );
};
