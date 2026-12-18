import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Translator } from "@openresus/i18n";

import type { MachineContext, MonitorG1Event } from "../machine/index.js";
import type { StageLayout } from "./layout-model.js";

/** What every part of the screen gets: the layout of the stage in force, the state and the way back. */
export interface ScreenPartProps {
  /** The layout tables of the stage in force (G1-STG-010). */
  readonly layout: StageLayout;
  /** The context of the machine; the part renders it and decides nothing (UI-41). */
  readonly context: MachineContext;
  /** The translator of the screen. */
  readonly i18n: Translator;
  /** Sends a press of a control to the machine. */
  readonly send: (event: MonitorG1Event) => void;
  /** Frame trigger of the sweeps; the display refresh by default, a manual one in tests. */
  readonly scheduler?: FrameScheduler | undefined;
}
