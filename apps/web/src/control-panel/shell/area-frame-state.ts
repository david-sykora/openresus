import { createSignal } from "solid-js";

import type { DeviceTabState } from "../device/use-device-tab-state.js";
import type { NavigationGuard } from "./navigation-guard.js";
import type { Accessor } from "solid-js";

/** What the frame over the content area shows (MX-94). */
export type FrameKind = "debriefing" | "settings";

/**
 * The frame over the area between the header and the dock (MX-94). The run screen creates it; "More
 * › Debriefing", "Open debriefing" and the end of the run open the debriefing in it, "Edit…" and ⚙
 * of the panel "Monitor" open the settings editor, and "Back to the run" shows the screen again.
 * Every change goes through the navigation guard, so an editor or a note with unsaved changes is
 * asked first (ST-05).
 */
export interface AreaFrameState {
  /** What the frame shows; `undefined` while the screen shows. */
  readonly kind: Accessor<FrameKind | undefined>;
  /** Shows the debriefing in the frame. */
  readonly showDebriefing: () => void;
  /** Shows the settings editor of the controlled monitor in the frame. */
  readonly showSettings: () => void;
  /** "Back to the run": closes the frame. */
  readonly back: () => void;
  /**
   * The control that had the focus when the frame opened, so the focus can go back to it when the
   * frame closes; `undefined` when none had it.
   */
  readonly opener: () => HTMLElement | undefined;
}

/** The part of the state of the monitors that the frame reads: the switch of the settings editor. */
export type EditorSwitch = Pick<DeviceTabState, "editing" | "openEditor" | "closeEditor">;

/**
 * The state of the frame of one run screen. The settings editor is open while the device state says
 * so (it belongs to one device instance and closes with it, ST-06); the debriefing has its own flag.
 *
 * @param device - The state of the monitors, which holds the editor switch.
 * @param guard - Asks the editor or the note that holds unsaved work.
 */
export function createAreaFrame(device: EditorSwitch, guard: NavigationGuard): AreaFrameState {
  const [debriefing, setDebriefing] = createSignal(false);
  let opener: HTMLElement | undefined;
  const remember = (): void => {
    if (kind() !== undefined) {
      return;
    }
    const active = document.activeElement;
    opener = active instanceof HTMLElement && active !== document.body ? active : undefined;
  };
  const kind = (): FrameKind | undefined => {
    if (device.editing()) {
      return "settings";
    }
    return debriefing() ? "debriefing" : undefined;
  };
  return {
    kind,
    opener: () => opener,
    showDebriefing: (): void => {
      if (kind() === "debriefing") {
        return;
      }
      guard.request(() => {
        remember();
        device.closeEditor();
        setDebriefing(true);
      });
    },
    showSettings: (): void => {
      // The editor that is shown already stays where it is, so nothing is asked (ST-05).
      if (kind() === "settings") {
        return;
      }
      guard.request(() => {
        remember();
        setDebriefing(false);
        device.openEditor();
      });
    },
    back: (): void => {
      guard.request(() => {
        device.closeEditor();
        setDebriefing(false);
      });
    },
  };
}
