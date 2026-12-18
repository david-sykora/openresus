import { Show, createMemo } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { NO_DISPLAYED_VALUES, sameDisplayedValues } from "../alarm/displayed-values.js";
import {
  audioPauseKeyYellowOf,
  displayedValuesFor,
  menuKeysOf,
  nibpViewOf,
  panelViewOf,
} from "../machine/index.js";
import { nibpSignalsOf } from "../nibp/nibp-signals.js";
import { MenuBar } from "./MenuBar.js";
import { MenuPanel } from "./MenuPanel.js";
import { reuseUnchanged, samePicture } from "./reuse-unchanged.js";

import type { DisplayedValues } from "../alarm/displayed-values.js";
import type { MachineSnapshot, MenuKeyView, PanelView } from "../machine/index.js";
import type { PanelValues } from "../menus/menu-definition.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link MenuLayer}. */
export interface MenuLayerProps {
  readonly snapshot: Accessor<MachineSnapshot>;
  /** The clock time as the screen reads it: the progress bar inside the NIBP Auto button follows it (B8-NBP-012). */
  readonly tick: Accessor<number>;
  readonly i18n: Translator;
}

/** The id of the NIBP Auto selection key of the `Non-Invasive Blood Pressure` menu (B8-NBP-012, B8-NBP-070). */
const NIBP_AUTO_CONTROL = "nibpAuto";

/** The values of the owner plus the progress bar of the NIBP Auto button, when NIBP Auto is on, and the displayed values of the alarm pages. */
function withProgress(
  values: PanelValues,
  fill: number | undefined,
  displayed: DisplayedValues,
): PanelValues {
  const shown: PanelValues = { ...values, displayed };
  return fill === undefined ? shown : { ...shown, progress: new Map([[NIBP_AUTO_CONTROL, fill]]) };
}

/**
 * The main menu bar (B8-SCR-049 to B8-SCR-067) and, while a menu is open, the menu panel over the
 * left of the waveform area and the lower slots 1 and 2 (B8-SCR-052). The NIBP keys follow the NIBP
 * state (B8-SCR-065); the audio pause key follows the alarm state (B8-SCR-066, B8-ALM-106).
 * It renders machine selectors (UI-41).
 */
export const MenuLayer: Component<MenuLayerProps> = (props) => {
  const panel = createMemo((): PanelView | undefined => panelViewOf(props.snapshot().context));
  const pauseKeyYellow = createMemo(() => audioPauseKeyYellowOf(props.snapshot()));
  // A key whose picture did not change is the same object as before, so only the changed keys are drawn again.
  const keys = createMemo((previous: readonly MenuKeyView[] | undefined): readonly MenuKeyView[] =>
    reuseUnchanged(
      previous,
      menuKeysOf(nibpSignalsOf(props.snapshot().context.nibp), {
        audioPauseKeyYellow: pauseKeyYellow(),
      }),
      samePicture,
    ),
  );
  const autoFill = createMemo(
    (): number | undefined => nibpViewOf(props.snapshot().context, props.tick()).autoFill,
  );
  const displayed = createMemo(
    (): DisplayedValues => displayedValuesFor(props.snapshot(), props.tick()),
    NO_DISPLAYED_VALUES,
    { equals: sameDisplayedValues },
  );
  const focus = (): string | undefined => props.snapshot().context.focus;
  return (
    <>
      <MenuBar keys={keys()} focus={focus()} i18n={props.i18n} />
      <Show when={panel()}>
        {(view) => (
          <MenuPanel
            menu={view().menu}
            state={view().state}
            values={withProgress(view().values, autoFill(), displayed())}
            focus={focus()}
            i18n={props.i18n}
          />
        )}
      </Show>
    </>
  );
};
