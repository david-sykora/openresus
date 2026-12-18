import { Show } from "solid-js";

import { RUN_CONNECTION_BANNER_ID } from "../shell/ConnectionBanner.js";
import { DeskDraftBar } from "./DeskDraftBar.js";
import { SwitchModeDialog } from "./SwitchModeDialog.js";

import type { DeskDrafts } from "./desk-drafts.js";
import type { DraftControls } from "./use-draft-controls.js";
import type { Component } from "solid-js";

/** Props of {@link DeskDraftControls}. */
export interface DeskDraftControlsProps {
  readonly drafts: DeskDrafts;
  readonly controls: DraftControls;
  /** The width class of the window: the phone cuts the texts of the bar (MX-56). */
  readonly compact: boolean;
  /** The connection is lost and the client joins again: the banner describes why "Send" is off. */
  readonly connectionLost: boolean;
}

/**
 * What the desk shows for its drafts besides the channels (MX-56, MX-58): the bar under the header
 * while drafts exist in "Prepare and send", and the dialog of the switch back to "Immediate".
 */
export const DeskDraftControls: Component<DeskDraftControlsProps> = (props) => {
  return (
    <>
      <Show when={props.drafts.mode() === "prepare" && props.drafts.any()}>
        <DeskDraftBar
          count={props.drafts.count()}
          compact={props.compact}
          sendDisabled={!props.controls.canSend()}
          sending={props.controls.sending()}
          describedBy={props.connectionLost ? RUN_CONNECTION_BANNER_ID : undefined}
          onCancel={props.controls.discard}
          onSend={props.controls.send}
        />
      </Show>
      <SwitchModeDialog
        open={props.controls.switchOpen()}
        count={props.drafts.count()}
        sendDisabled={!props.controls.canSend()}
        onSend={props.controls.sendAndSwitch}
        onDiscard={props.controls.discardAndSwitch}
        onCancel={props.controls.cancelSwitch}
      />
    </>
  );
};
