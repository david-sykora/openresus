import { A } from "@solidjs/router";
import { Show, createUniqueId } from "solid-js";

import type { Translator } from "@openresus/i18n";
import type { ScenarioDeviceAction, SessionCode } from "@openresus/protocol";

import { useTranslator } from "../i18n/translator-context.js";
import { LazyPicture } from "../landing/LazyPicture.js";
import { classNames } from "../ui/class-names.js";
import { ChevronRightIcon, LockIcon } from "./picker-icons.js";
import { PICKER_BAND_SIZES } from "./picker-picture.js";
import styles from "./PickerRow.module.css";
import { titleText } from "./title-text.js";

import type { PictureSource } from "../landing/pictures.js";
import type { PickerDevice, PickerDeviceKind } from "./picker-outcome.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link PickerRow}. */
export interface PickerRowProps {
  readonly device: PickerDevice;
  /** The code of the training, the first part of the address of the device page. */
  readonly code: SessionCode;
}

/** The line of a locked row that names what the model lacks. */
interface RowReason {
  readonly id: string;
  readonly text: string;
}

/** Props of the content of a row. */
interface RowTextProps {
  readonly device: PickerDevice;
  readonly nameId: string;
  readonly kindId: string;
  /** Set only for a locked row. */
  readonly reason?: RowReason | undefined;
}

/** Props of {@link RowBand}. */
interface RowBandProps {
  readonly picture: PictureSource;
}

/** Props of {@link CardContent}: the text, the end icon and, for a locked card, the reason. */
interface CardContentProps extends RowTextProps {
  /** The chevron of a link or the lock of a locked card. */
  readonly icon: JSX.Element;
}

/** Props of {@link LockedRow}. */
interface LockedRowProps {
  readonly device: PickerDevice;
}

/** The word of one action a scenario needs that a model cannot send (MP-08). */
function missingWord(translator: Translator, action: ScenarioDeviceAction): string {
  switch (action) {
    case "defibrillate":
      return translator.t("common.deviceHost.picker.missing.shock");
    case "syncChanged":
      return translator.t("common.deviceHost.picker.missing.sync");
    case "pacingChanged":
      return translator.t("common.deviceHost.picker.missing.pacing");
    case "analysisStarted":
      return translator.t("common.deviceHost.picker.missing.analysis");
    case "twelveLeadAcquired":
      return translator.t("common.deviceHost.picker.missing.twelveLead");
    default: {
      const unexpected: never = action;
      return unexpected;
    }
  }
}

/** The text under the name of a model: a monitor with therapy or a patient monitor (MP-22). */
function kindText(translator: Translator, kind: PickerDeviceKind): string {
  return kind === "therapy"
    ? translator.t("common.deviceHost.picker.kind.therapy")
    : translator.t("common.deviceHost.picker.kind.monitor");
}

/** The name of the model, its kind and, in a locked row, what is missing. */
const RowText: Component<RowTextProps> = (props) => {
  const translator = useTranslator();
  return (
    <span class={styles["text"]}>
      <span id={props.nameId} class={styles["name"]}>
        {titleText(translator, props.device.definition.manifest.titleKey)}
      </span>
      <span id={props.kindId} class={styles["kind"]}>
        {kindText(translator, props.device.kind)}
      </span>
      <Show when={props.reason}>
        {(reason) => (
          <span id={reason().id} class={styles["reason"]}>
            {reason().text}
          </span>
        )}
      </Show>
    </span>
  );
};

/**
 * The band above the text of a card (MP-28, MP-29): the device front on the soft surface, standing on
 * its lower edge. The picture is decoration (`alt=""`, MP-32); the link or the group is named by the
 * model, as the row was.
 */
const RowBand: Component<RowBandProps> = (props) => {
  return (
    <div class={styles["band"]}>
      <LazyPicture
        source={props.picture}
        sizes={PICKER_BAND_SIZES}
        alt=""
        imageClass={styles["picture"]}
      />
    </div>
  );
};

/**
 * What stands in a card, the band, when the model has a picture (MP-34), then the text row with the
 * name, the kind, the reason of a locked card and the icon at the end (MP-28, MP-30).
 */
const CardContent: Component<CardContentProps> = (props) => {
  return (
    <>
      <Show when={props.device.picture}>{(picture) => <RowBand picture={picture()} />}</Show>
      <div class={styles["body"]}>
        <RowText
          device={props.device}
          nameId={props.nameId}
          kindId={props.kindId}
          reason={props.reason}
        />
        {props.icon}
      </div>
    </>
  );
};

/**
 * A model the chosen scenario locks (MP-24): not a link, but a disabled row that keeps its size and
 * place and stays reachable with the keyboard. A lock replaces the chevron and a third line names
 * what is missing in words, so the state never rests on colour alone (UI-32).
 */
const LockedRow: Component<LockedRowProps> = (props) => {
  const translator = useTranslator();
  const nameId = createUniqueId();
  const kindId = createUniqueId();
  const reasonId = createUniqueId();
  const missing = (): string =>
    props.device.missingActions.map((action) => missingWord(translator, action)).join(", ");
  return (
    <div
      class={classNames([styles["row"], styles["locked"]])}
      role="group"
      aria-disabled="true"
      aria-labelledby={nameId}
      aria-describedby={`${kindId} ${reasonId}`}
      tabindex="0"
    >
      <CardContent
        device={props.device}
        nameId={nameId}
        kindId={kindId}
        reason={{
          id: reasonId,
          text: translator.t("common.deviceHost.picker.locked", { missing: missing() }),
        }}
        icon={<LockIcon class={styles["icon"]} />}
      />
    </div>
  );
};

/**
 * One card of the picker's list (MP-22, MP-24, MP-28): a link to the device page of the model, or,
 * when the chosen scenario cannot run on the model, a disabled card with the reason in words. A model
 * with a picture has the band above its text; one without is a plain row (MP-34).
 */
export const PickerRow: Component<PickerRowProps> = (props) => {
  const nameId = createUniqueId();
  const kindId = createUniqueId();
  return (
    <li class={styles["item"]}>
      <Show
        when={props.device.missingActions.length === 0}
        fallback={<LockedRow device={props.device} />}
      >
        <A
          class={styles["row"]}
          href={`/d/${props.code}/${props.device.definition.manifest.id}`}
          aria-labelledby={nameId}
          aria-describedby={kindId}
        >
          <CardContent
            device={props.device}
            nameId={nameId}
            kindId={kindId}
            icon={<ChevronRightIcon class={styles["icon"]} />}
          />
        </A>
      </Show>
    </li>
  );
};
