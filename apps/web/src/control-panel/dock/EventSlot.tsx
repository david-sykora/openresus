import { createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { closeOpenModals } from "../../ui/modal-stack.js";
import { EventSheet } from "../events/EventSheet.js";
import { useMinWidth } from "../shell/use-min-width.js";
import styles from "./dock.module.css";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Component } from "solid-js";

/** Props of {@link EventSlot}. */
export interface EventSlotProps {
  readonly client: InstructorSessionClient;
  readonly enabled: boolean;
}

/** From this window width the button reads "+ Record an event" (MX-80, `--split` and the 700 px step of the dock). */
const LONG_LABEL_MIN_WIDTH_PX = 700;

/**
 * The "+ Record an event" slot (MX-80): the primary button that opens the event dialog, with the
 * hint "drug · call · procedure" under it from `--split` (shown by the style sheet) and the label
 * "+ Event" below 700 px.
 */
export const EventSlot: Component<EventSlotProps> = (props) => {
  const { t } = useTranslator();
  const long = useMinWidth(LONG_LABEL_MIN_WIDTH_PX);
  const [open, setOpen] = createSignal(false);
  return (
    <div class={styles["cell"]}>
      <div class={styles["eventSlot"]}>
        <Button
          variant="accent"
          emphasis
          block
          label={long() ? t("controlPanel.shell.addEventLong") : t("controlPanel.shell.addEvent")}
          disabled={!props.enabled}
          onClick={() => {
            // One dialog at a time; a dialog that keeps itself open blocks the sheet.
            if (closeOpenModals()) {
              setOpen(true);
            }
          }}
        />
        <span class={styles["eventHint"]}>{t("controlPanel.shell.eventHint")}</span>
      </div>
      <EventSheet
        client={props.client}
        enabled={props.enabled}
        open={open()}
        onClose={() => {
          setOpen(false);
        }}
      />
    </div>
  );
};
