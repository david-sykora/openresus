import type { MonitorB8SetupProfile } from "@openresus/protocol";

import type { MenuLookup } from "../menus/menu-definition.js";
import type { PanelState } from "../menus/panel-state.js";
import type { MessageState } from "../messages/message-model.js";
import type { TwelveLeadScreenView } from "../twelve-lead/twelve-lead-view.js";

/** What the target source sees of the machine (B8-CTL-033). */
export interface TargetView {
  /** The settings in force. */
  readonly settings: MonitorB8SetupProfile;
  /** The active messages. */
  readonly messages: MessageState;
  /** The open menu panel; `undefined` on the main screen (B8-SCR-052). */
  readonly panel: PanelState | undefined;
  /** The menus of the device. */
  readonly menus: MenuLookup;
  /** The open 12-lead view; `undefined` while none is open (B8-L12-005). */
  readonly twelveLead: TwelveLeadScreenView | undefined;
}
