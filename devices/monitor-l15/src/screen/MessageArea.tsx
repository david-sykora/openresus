import { Show, createMemo } from "solid-js";

import type { LayoutRect } from "@openresus/device-sdk";

import { selectMessageState } from "../machine/index.js";
import { selectMessages } from "../messages/index.js";
import { MESSAGE_BASELINE_OFFSET, MESSAGE_ROWS } from "./layout.js";
import { messageText } from "./message-text.js";
import { PacerLineFields } from "./PacerLineFields.js";
import { useScreen } from "./screen-context.js";
import { ScreenText } from "./ScreenText.js";

import type { ActiveMessage } from "../messages/index.js";
import type { Component } from "solid-js";

/** Props of {@link MessageRow}. */
interface MessageRowProps {
  readonly row: LayoutRect;
  readonly message: ActiveMessage | undefined;
}

/** One message row: the message bar and the centred text, or the three fields of the pacer line (L15-SCR-020, L15-SCR-104, L15-PAC-028). */
const MessageRow: Component<MessageRowProps> = (props) => {
  const screen = useScreen();
  return (
    <Show when={props.message}>
      {(message) => (
        <g data-testid="message-row">
          <rect {...props.row} fill={screen.palette().messageBar} />
          <Show
            when={message().key === "pacerLine"}
            fallback={
              <ScreenText
                textClass="message"
                x={props.row.x + props.row.width / 2}
                y={props.row.y + MESSAGE_BASELINE_OFFSET}
                anchor="middle"
                fill={screen.palette().messageText}
              >
                {messageText(screen.i18n, message())}
              </ScreenText>
            }
          >
            <PacerLineFields row={props.row} params={message().params} />
          </Show>
        </g>
      )}
    </Show>
  );
};

/**
 * The message area (L15-SCR-020): the two rows over the lower waveform area.
 * The machine chooses which message stands in which row (L15-MSG-003); the pacer line is one of
 * the messages while it shows (L15-PAC-028, L15-PAC-034).
 */
export const MessageArea: Component = () => {
  const screen = useScreen();
  const rows = createMemo(() => selectMessages(selectMessageState(screen.snapshot())));
  return (
    <g data-testid="message-area">
      <MessageRow row={MESSAGE_ROWS.upper} message={rows().upper} />
      <MessageRow row={MESSAGE_ROWS.lower} message={rows().lower} />
    </g>
  );
};
