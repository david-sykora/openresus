import { Show } from "solid-js";

import type { PauseInterval } from "@openresus/timeline";

import { useTranslator } from "../../i18n/translator-context.js";
import { SegmentedControl } from "../../ui/SegmentedControl.js";
import { formatRunTime } from "../shell/format-run-time.js";
import { runMsAt } from "../shell/run-clock.js";
import { PRESET_SELECTIONS, resolveEntryTime } from "./time-offset.js";
import styles from "./time-selector.module.css";

import type { SegmentOption } from "../../ui/SegmentedControl.js";
import type { EntryTime, TimeChoice, TimeSelection, UnusableReason } from "./time-offset.js";
import type { Component } from "solid-js";

/** Props of {@link TimeSelector}. */
export interface TimeSelectorProps {
  /** Visible label left of the choices ("Time", "Recording time"). */
  readonly label: string;
  /** Accessible name of the group of choices. */
  readonly groupLabel: string;
  readonly choice: TimeChoice;
  /** The current session time, in milliseconds. */
  readonly nowMs: number;
  /** The session time the run started at; `null` in preparation. */
  readonly startedAtMs: number | null;
  /** The pauses of the run, whose time the run time leaves out; none by default. */
  readonly pauses?: readonly PauseInterval[];
  /** Offers "other…", a typed run time (the event sheet); the checklist has none. */
  readonly allowCustom: boolean;
  /** Offers the offsets −10 s, −30 s and −1 min; `false` for a late entry after the run. Defaults to `true`. */
  readonly allowOffsets?: boolean;
  readonly disabled: boolean;
  /** Prefix of the ids of the field and its message, unique on the page. */
  readonly idPrefix: string;
  readonly onChange: (choice: TimeChoice) => void;
}

type Translate = ReturnType<typeof useTranslator>["t"];

function isSelection(value: string): value is TimeSelection {
  return value === "custom" || PRESET_SELECTIONS.some((selection) => selection === value);
}

/** The text under the field for a typed time that cannot be used; none for an empty field. */
function problemText(reason: UnusableReason, maxText: string, t: Translate): string | undefined {
  switch (reason) {
    case "format":
      return t("controlPanel.events.time.errorFormat");
    case "range":
      return t("controlPanel.events.time.errorRange", { max: maxText });
    case "empty":
    case "preparation":
      return undefined;
    default: {
      const unexpected: never = reason;
      return unexpected;
    }
  }
}

function selectorOptions(props: TimeSelectorProps, t: Translate): readonly SegmentOption[] {
  const now =
    props.startedAtMs === null
      ? t("controlPanel.events.time.nowPreparation")
      : t("controlPanel.events.time.now", {
          time: formatRunTime(
            runMsAt(
              { startedAtMs: props.startedAtMs, endedAtMs: null, pauses: props.pauses ?? [] },
              props.nowMs,
            ),
          ),
        });
  const offsets: readonly SegmentOption[] = [
    { value: "10s", label: t("controlPanel.events.time.minus10s") },
    { value: "30s", label: t("controlPanel.events.time.minus30s") },
    { value: "1min", label: t("controlPanel.events.time.minus1min") },
  ];
  return [
    { value: "now", label: now },
    ...(props.allowOffsets === false ? [] : offsets),
    ...(props.allowCustom
      ? [
          {
            value: "custom",
            label: t("controlPanel.events.time.custom"),
            disabled: props.startedAtMs === null,
          },
        ]
      : []),
  ];
}

/** Props of {@link CustomTimeField}. */
interface CustomTimeFieldProps {
  readonly value: string;
  readonly disabled: boolean;
  readonly invalid: boolean;
  readonly idPrefix: string;
  readonly onInput: (text: string) => void;
}

/** The run-time field of "other…". */
const CustomTimeField: Component<CustomTimeFieldProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["custom"]}>
      <label class={styles["customLabel"]} for={`${props.idPrefix}-custom`}>
        {t("controlPanel.events.time.customField")}
      </label>
      <input
        id={`${props.idPrefix}-custom`}
        class={styles["customInput"]}
        type="text"
        inputmode="numeric"
        autocomplete="off"
        value={props.value}
        disabled={props.disabled}
        aria-invalid={props.invalid}
        aria-describedby={`${props.idPrefix}-note`}
        onInput={(event) => {
          props.onInput(event.currentTarget.value);
        }}
      />
    </div>
  );
};

/**
 * The time of an entry: "now" with the run time, −10 s, −30 s, −1 min and, in the event sheet,
 * "other…" with a run-time field. In preparation "now" reads "preparation" and "other…" is
 * disabled. A note says when an offset was set to the start of the run.
 */
export const TimeSelector: Component<TimeSelectorProps> = (props) => {
  const { t } = useTranslator();
  const resolved = (): EntryTime =>
    resolveEntryTime(props.choice, props.nowMs, props.startedAtMs, props.pauses);
  const maxText = (): string =>
    formatRunTime(
      props.startedAtMs === null
        ? 0
        : runMsAt(
            { startedAtMs: props.startedAtMs, endedAtMs: null, pauses: props.pauses ?? [] },
            props.nowMs,
          ),
    );
  const problem = (): string | undefined => {
    const time = resolved();
    return time.kind === "invalid" ? problemText(time.reason, maxText(), t) : undefined;
  };
  const clamped = (): boolean => {
    const time = resolved();
    return time.kind === "ok" && time.clamped;
  };
  const note = (): string => problem() ?? (clamped() ? t("controlPanel.events.time.clamped") : "");
  return (
    <div class={styles["selector"]}>
      <span class={styles["label"]}>{props.label}</span>
      <SegmentedControl
        label={props.groupLabel}
        labelHidden
        value={props.choice.selection}
        options={selectorOptions(props, t)}
        disabled={props.disabled}
        onChange={(value) => {
          if (isSelection(value)) {
            props.onChange({ selection: value, customText: props.choice.customText });
          }
        }}
      />
      <Show when={props.choice.selection === "custom"}>
        <CustomTimeField
          value={props.choice.customText}
          disabled={props.disabled}
          invalid={problem() !== undefined}
          idPrefix={props.idPrefix}
          onInput={(text) => {
            props.onChange({ selection: "custom", customText: text });
          }}
        />
      </Show>
      <p id={`${props.idPrefix}-note`} class={styles["note"]} role="status">
        {note()}
      </p>
    </div>
  );
};
