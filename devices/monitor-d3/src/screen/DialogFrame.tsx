import { For, Match, Show, Switch } from "solid-js";

import { entryOf } from "../lookup.js";
import {
  BUTTON_LABEL_INSET,
  PANEL_BODY,
  PANEL_BOX,
  TITLE_BAR,
  TITLE_CENTRE_X,
} from "../menus/panel-geometry.js";
import { lineCentresOf, wrapMessage } from "./dialog-view.js";
import { ScreenText } from "./ScreenText.js";
import { BoxOutline, BoxRect } from "./Shapes.js";
import { centredBaselineOf } from "./text-position.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";

import type { PasswordKeyView, SyncSourceView, PasswordView } from "./dialog-view.js";
import type { PaletteColours } from "./palette.js";
import type { Component } from "solid-js";

/** What a dialog frame draws: the title, a message or a password field with keys. */
export interface DialogViewProps {
  /** The title of the owner; the depleted dialog has none (OQ-2420). */
  readonly title: string;
  /** The message, wrapped to up to three lines; empty for the password dialog. */
  readonly message: string;
  /** The password field and keys, or `undefined` for a message dialog. */
  readonly password: PasswordView | undefined;
  /** The buttons of the sync source dialog, or `undefined` (D3-SYN-021). */
  readonly sync?: SyncSourceView | undefined;
  readonly colours: PaletteColours;
}

/** An asterisk sits high in its glyph box, so its baseline lies this far below that of a centred text (px, OQ-2418). */
const STAR_BASELINE_OFFSET = 4;

/** A key or button of a dialog as drawn. */
interface DialogKeyView extends Pick<PasswordKeyView, "box" | "label" | "focused"> {
  readonly key: string;
}

/** Props of {@link DialogKeys}. */
interface DialogKeysProps {
  readonly keys: readonly DialogKeyView[];
  readonly idPrefix: string;
  readonly colours: PaletteColours;
}

/** The keys or buttons of a dialog (D3-SCR-069 looks): the focused one in `menuFocusFill`. */
const DialogKeys: Component<DialogKeysProps> = (props) => (
  <For each={props.keys}>
    {(key) => (
      <g data-testid={`${props.idPrefix}-${key.key}`} data-focused={key.focused ? "true" : "false"}>
        <Show when={key.focused}>
          <BoxRect box={key.box} fill={props.colours.menuFocusFill} />
        </Show>
        <BoxOutline
          box={key.box}
          colour={key.focused ? props.colours.menuFocusEdge : props.colours.menuItemEdge}
          widthPx={key.focused ? 2 : 1}
        />
        <ScreenText
          typeClass="menuItem"
          x={key.box.left + (key.box.right - key.box.left + 1) / 2}
          y={centredBaselineOf(key.box, "menuItem")}
          fill={key.focused ? props.colours.menuFocusText : props.colours.menuText}
          anchor="middle"
        >
          {key.label}
        </ScreenText>
      </g>
    )}
  </For>
);

/** Props of {@link PasswordKeys}. */
interface PasswordKeysProps {
  readonly view: PasswordView;
  readonly colours: PaletteColours;
}

/** The keys of a password dialog (D3-PWR-073): item looks of D3-SCR-069, the focused key `menuFocusFill`. */
const PasswordKeys: Component<PasswordKeysProps> = (props) => (
  <g data-testid="password-dialog">
    <ScreenText
      typeClass="menuItem"
      x={props.view.labelX}
      y={centredBaselineOf(props.view.field, "menuItem")}
      fill={props.colours.menuText}
      testId="password-label"
    >
      {props.view.fieldLabel}
    </ScreenText>
    <BoxRect box={props.view.field} fill={props.colours.menuEditFill} testId="password-field" />
    <BoxOutline box={props.view.field} colour={props.colours.menuItemEdge} widthPx={1} />
    <ScreenText
      typeClass="menuItem"
      x={props.view.field.left + BUTTON_LABEL_INSET}
      y={centredBaselineOf(props.view.field, "menuItem") + STAR_BASELINE_OFFSET}
      fill={props.colours.menuEditText}
      testId="password-stars"
    >
      {props.view.stars}
    </ScreenText>
    <DialogKeys keys={props.view.keys} idPrefix="password-key" colours={props.colours} />
  </g>
);

/**
 * A dialog (D3-SCR-080): the panel frame with the title of its owner, and in the body the message
 * centred on x 400 in `menuText`, type class `dialogText`, one to three lines 34 px apart centred
 * as a block on y 290, or the password field and keys. The answers on soft keys are drawn by the
 * bottom row (D3-SCR-081).
 */
export const DialogFrame: Component<DialogViewProps> = (props) => {
  const lines = (): readonly string[] => wrapMessage(props.message);
  const halfCap = entryOf(TYPE_CLASSES, "dialogText").heightPx / 2;
  return (
    <g data-testid="dialog" data-password={props.password === undefined ? "false" : "true"}>
      <BoxRect box={PANEL_BOX} fill={props.colours.menuFrame} testId="menu-frame" />
      <BoxRect box={TITLE_BAR} fill={props.colours.menuTitleFill} testId="menu-title-bar" />
      <BoxRect box={PANEL_BODY} fill={props.colours.menuBody} testId="menu-body" />
      <ScreenText
        typeClass="menuTitle"
        x={TITLE_CENTRE_X}
        y={baselineOf(TITLE_BAR.top + 11, "menuTitle")}
        fill={props.colours.menuTitleText}
        anchor="middle"
        testId="dialog-title"
      >
        {props.title}
      </ScreenText>
      <Switch>
        <Match when={props.password}>
          {(password) => <PasswordKeys view={password()} colours={props.colours} />}
        </Match>
        <Match when={props.sync}>
          {(sync) => (
            <g data-testid="sync-source-dialog">
              <DialogKeys keys={sync().keys} idPrefix="sync-source-key" colours={props.colours} />
            </g>
          )}
        </Match>
        <Match when={true}>
          <For each={lineCentresOf(lines().length)}>
            {(centre, index) => (
              <ScreenText
                typeClass="dialogText"
                x={TITLE_CENTRE_X}
                y={centre + halfCap}
                fill={props.colours.menuText}
                anchor="middle"
                testId="dialog-line"
              >
                {lines().at(index()) ?? ""}
              </ScreenText>
            )}
          </For>
        </Match>
      </Switch>
    </g>
  );
};
