import { Show } from "solid-js";

import { AedWindowSlot } from "./AedWindow.js";
import { ManualWindowSlot } from "./ManualWindow.js";
import { PacerWindowSlot } from "./PacerWindow.js";
import { Windows } from "./Windows.js";

import type { AedWindowView } from "./aed-window-model.js";
import type { ManualWindowView } from "./manual-window-model.js";
import type { PacerWindowView } from "./pacer-window-model.js";
import type { PaletteColours } from "./palette.js";
import type { WindowView } from "./screen-views.js";
import type { TherapyColours } from "./theme.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link TherapyContents}. */
export interface TherapyContentsProps {
  readonly manual: Accessor<ManualWindowView | undefined>;
  readonly aed: Accessor<AedWindowView | undefined>;
  readonly pacer: Accessor<PacerWindowView | undefined>;
  /** The therapy window of the layout; its top is the origin of the layout offsets. */
  readonly window: Accessor<WindowView | undefined>;
  readonly colours: PaletteColours;
  readonly therapy: TherapyColours;
}

/** The therapy window or the pacer window: its frame and label, and its contents for Manual Defib (07, 08), AED (06) or Pacer mode (09); the view of the mode not in force is `undefined`. */
export const TherapyContents: Component<TherapyContentsProps> = (props) => (
  <>
    <Show when={props.window()}>{(view) => <Windows view={view()} colours={props.colours} />}</Show>
    <ManualWindowSlot
      manual={props.manual}
      window={props.window}
      colours={props.colours}
      therapy={props.therapy}
    />
    <AedWindowSlot
      aed={props.aed}
      window={props.window}
      colours={props.colours}
      therapy={props.therapy}
    />
    <PacerWindowSlot pacer={props.pacer} window={props.window} colours={props.colours} />
  </>
);
