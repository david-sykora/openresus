import { Show } from "solid-js";

import { entryOf } from "../lookup.js";
import { boxOf, heightOf, widthOf } from "./layout.js";
import { ScreenText } from "./ScreenText.js";
import { BoxOutline, BoxRect } from "./Shapes.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";
import { THERAPY_MODE_CAP_OFFSET, THERAPY_MODE_CENTRE_X, WINDOW_EDGE_PX } from "./window-layout.js";

import type { Box } from "./layout.js";
import type { PaletteColours } from "./palette.js";
import type { WindowView } from "./screen-views.js";
import type { TextAnchor } from "./ScreenText.js";
import type { TypeClass } from "./typography.js";
import type { Component } from "solid-js";

/** The looks of the texts in the windows (D3-SCR-048, D3-SCR-049): the type class and the colour token of each. */
export type WindowTextLook =
  | "mode"
  | "prompt"
  | "energy"
  | "countdown"
  | "info"
  | "infoValue"
  | "pacerLabel"
  | "pacerStatus"
  | "pacerValue";

/** The type class and the palette token of a window text look. */
interface LookSpec {
  readonly typeClass: TypeClass;
  readonly token: keyof PaletteColours;
}

const WINDOW_TEXT_LOOKS: Readonly<Record<WindowTextLook, LookSpec>> = {
  mode: { typeClass: "therapyMode", token: "therapyLabel" },
  prompt: { typeClass: "therapyPrompt", token: "therapyText" },
  energy: { typeClass: "energyLarge", token: "energy" },
  countdown: { typeClass: "cprCountdown", token: "energy" },
  info: { typeClass: "therapyInfo", token: "therapyLabel" },
  infoValue: { typeClass: "therapyInfoValue", token: "therapyText" },
  pacerLabel: { typeClass: "windowLabel", token: "therapyLabel" },
  pacerStatus: { typeClass: "windowStatus", token: "therapyText" },
  pacerValue: { typeClass: "pacerValue", token: "energy" },
};

/** Props of {@link WindowText}. */
export interface WindowTextProps {
  readonly look: WindowTextLook;
  /** The `x` at the anchor and the `y` of the cap top; the owner of the text chooses them. */
  readonly x: number;
  readonly capTop: number;
  readonly anchor?: TextAnchor;
  /** The width in px the text may take; a wider text is narrowed to it (`ScreenText`). */
  readonly fitWidth?: number;
  readonly colours: PaletteColours;
  readonly children: string;
}

/**
 * A text in a window in one of its looks (D3-SCR-048, D3-SCR-049): the mode label, the prompt, the
 * energy number, `Energy:` and `Shocks:` with their values, the pacer labels, the pacer status and
 * the pacer digits. Their contents and positions come from the models of the windows.
 */
export const WindowText: Component<WindowTextProps> = (props) => {
  const look = (): LookSpec => entryOf(WINDOW_TEXT_LOOKS, props.look);
  return (
    <ScreenText
      typeClass={look().typeClass}
      x={props.x}
      y={baselineOf(props.capTop, look().typeClass)}
      fill={props.colours[look().token]}
      {...(props.anchor === undefined ? {} : { anchor: props.anchor })}
      {...(props.fitWidth === undefined ? {} : { fitWidth: props.fitWidth })}
      testId={`window-text-${props.look}`}
    >
      {props.children}
    </ScreenText>
  );
};

/** Props of {@link Windows}. */
export interface WindowsProps {
  readonly view: WindowView;
  readonly colours: PaletteColours;
}

/** The bottom 2 px of a window (D3-SCR-047, D3-SCR-049). */
export function windowEdgeOf(box: Box): Box {
  return boxOf(box.left, box.bottom - WINDOW_EDGE_PX + 1, box.right, box.bottom);
}

/**
 * The therapy window and the pacer window (D3-SCR-047 to D3-SCR-049): x 0..799 at the y range of the
 * layout, filled `therapyBg`, the bottom 2 px in `therapyEdge`; no separator crosses it. The
 * therapy window carries the mode label in `therapyLabel` and `therapyMode`, centred on x 86 with
 * its cap top at window top + 10; what else they show comes from the models of the windows.
 */
export const Windows: Component<WindowsProps> = (props) => (
  <g data-testid={`${props.view.kind}-window`}>
    <BoxRect box={props.view.box} fill={props.colours.therapyBg} testId="window-fill" />
    <BoxRect
      box={windowEdgeOf(props.view.box)}
      fill={props.colours.therapyEdge}
      testId="window-edge"
    />
    <Show when={props.view.modeLabel}>
      {(label) => (
        <WindowText
          look="mode"
          x={THERAPY_MODE_CENTRE_X}
          capTop={props.view.box.top + THERAPY_MODE_CAP_OFFSET}
          anchor="middle"
          colours={props.colours}
        >
          {label()}
        </WindowText>
      )}
    </Show>
  </g>
);

/** Props of {@link PacerFocusField}. */
export interface PacerFocusFieldProps {
  /** The box of the focused or edited field (09 gives its extents). */
  readonly box: Box;
  readonly text: string;
  readonly colours: PaletteColours;
}

/**
 * A focused or edited pacer field (D3-SCR-050): a box in `pacerFocusFill` with a 1 px outline in
 * `pacerFocusEdge` on its inner edge and its digits or text in `pacerFocusText`, instead of the
 * cursor outline.
 */
export const PacerFocusField: Component<PacerFocusFieldProps> = (props) => (
  <g data-testid="pacer-focus-field">
    <BoxRect box={props.box} fill={props.colours.pacerFocusFill} testId="pacer-focus-fill" />
    <BoxOutline
      box={props.box}
      colour={props.colours.pacerFocusEdge}
      widthPx={1}
      testId="pacer-focus-edge"
    />
    <ScreenText
      typeClass="pacerValue"
      x={props.box.left + widthOf(props.box) / 2}
      y={props.box.top + heightOf(props.box) / 2 + entryOf(TYPE_CLASSES, "pacerValue").heightPx / 2}
      fill={props.colours.pacerFocusText}
      anchor="middle"
      testId="pacer-focus-text"
    >
      {props.text}
    </ScreenText>
  </g>
);
