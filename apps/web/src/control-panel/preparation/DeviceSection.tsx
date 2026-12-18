import { For, Show, createUniqueId } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { classNames } from "../../ui/class-names.js";
import { DisclosureRegion } from "../../ui/Disclosure.js";
import { InlineAlert } from "../../ui/InlineAlert.js";
import { ChevronDownIcon } from "../../ui/paper-icons.js";
import { QrCode } from "../../ui/QrCode.js";
import styles from "./device-section.module.css";
import { isCodeFoldable } from "./monitor-overview.js";
import { StatusBlock, WaitingStatus } from "./MonitorStatus.js";
import { ParticipantLink } from "./ParticipantLink.js";
import { QrFigure } from "./QrFigure.js";

import type { Participants } from "./use-participants.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link DeviceSection}. */
export interface DeviceSectionProps {
  readonly participants: Participants;
  /** From `--split`: the QR code is 200 px beside the code and the hint replaces the caption (SX-59). */
  readonly desktop: boolean;
}

/** Props of {@link CodeValue}. */
interface CodeValueProps {
  /** `hero` is the large code of the waiting state, `line` the one of the connected state. */
  readonly size: "hero" | "line";
  readonly code: string;
}

/** The label "Training code" over the code in the mono font (SX-57, SX-60, UI-33). */
const CodeValue: Component<CodeValueProps> = (props) => {
  const { t } = useTranslator();
  return (
    <p
      class={classNames([styles["code"], props.size === "hero" ? styles["hero"] : styles["line"]])}
    >
      <span class={styles["codeLabel"]}>{t("controlPanel.preparation.codeLabel")}</span>
      <span class={styles["codeValue"]} data-analytics-mask="">
        {props.code}
      </span>
    </p>
  );
};

/** Props of {@link JoinDetails}. */
interface JoinDetailsProps extends DeviceSectionProps {
  /** The code stands with the QR code (the waiting state); without it the details only unfold (SX-60). */
  readonly withCode: boolean;
}

/**
 * The QR code, the caption or the hint, and the link row (SX-57, SX-59). On a phone they stand under
 * each other, centred, under the code; from `--split` the QR code is on the left and the code, the hint
 * and the link row on the right.
 */
const JoinDetails: Component<JoinDetailsProps> = (props) => {
  const { t } = useTranslator();
  const code = (): JSX.Element => <CodeValue size="hero" code={props.participants.code()} />;
  return (
    <Show
      when={props.desktop}
      fallback={
        <div class={styles["phoneDetails"]}>
          <Show when={props.withCode}>{code()}</Show>
          <QrFigure link={props.participants.link()} size="medium" />
          <ParticipantLink link={props.participants.link()} />
        </div>
      }
    >
      <div class={styles["deskDetails"]}>
        <QrCode
          text={props.participants.link()}
          label={t("controlPanel.preparation.qrLabel")}
          showText={false}
          size="large"
        />
        <div class={styles["deskText"]}>
          <Show when={props.withCode}>{code()}</Show>
          <p class={styles["hint"]}>{t("controlPanel.preparation.deviceHint")}</p>
          <ParticipantLink link={props.participants.link()} />
        </div>
      </div>
    </Show>
  );
};

/**
 * At least one device has joined (SX-60): a status block for each device in join order, the code
 * with "QR and link" beside it (on a desktop the blocks stand on the left and the code in a box on
 * the right), and under them, while it is unfolded, the QR code, the caption or hint and the link
 * row. While a device is lost or none is connected the details are open by themselves and the
 * toggle is left out, since a press could not fold them.
 */
const ConnectedBody: Component<DeviceSectionProps> = (props) => {
  const { t } = useTranslator();
  const regionId = createUniqueId();
  return (
    <>
      <div class={styles["connected"]}>
        <div class={styles["statuses"]}>
          <For each={props.participants.overview().monitors}>
            {(device) => <StatusBlock device={device} />}
          </For>
        </div>
        <div class={styles["codeRow"]}>
          <CodeValue size="line" code={props.participants.code()} />
          <Show when={isCodeFoldable(props.participants.overview())}>
            <Button
              variant="outline"
              tall
              label={t("controlPanel.preparation.showQr")}
              expanded={!props.participants.folded()}
              controls={regionId}
              trailingIcon={
                <ChevronDownIcon
                  class={classNames([
                    styles["chevron"],
                    props.participants.folded() ? undefined : styles["chevronOpen"],
                  ])}
                />
              }
              onClick={props.participants.toggleFold}
            />
          </Show>
        </div>
      </div>
      <DisclosureRegion open={!props.participants.folded()} regionId={regionId}>
        <JoinDetails {...props} withCode={false} />
      </DisclosureRegion>
    </>
  );
};

/**
 * The device section (SX-57..SX-60): "Connect a device" with "waiting to connect" and its spinner
 * while no device has joined, "Participants' devices" with a status block for each device after
 * that. The warning for a loopback address stands above the code (SX-07).
 */
export const DeviceSection: Component<DeviceSectionProps> = (props) => {
  const { t } = useTranslator();
  const headingId = createUniqueId();
  const waiting = (): boolean => props.participants.overview().monitors.length === 0;
  return (
    <section class={styles["section"]} aria-labelledby={headingId}>
      <div class={styles["head"]}>
        <h2 id={headingId} class={styles["title"]}>
          {waiting()
            ? t("controlPanel.preparation.connectTitle")
            : t("controlPanel.preparation.participantsTitle")}
        </h2>
        <Show when={waiting()}>
          <WaitingStatus />
        </Show>
      </div>
      <Show when={props.participants.loopback}>
        <InlineAlert tone="status" text={t("controlPanel.preparation.loopback")} />
      </Show>
      <Show when={waiting()} fallback={<ConnectedBody {...props} />}>
        <JoinDetails {...props} withCode />
      </Show>
    </section>
  );
};
