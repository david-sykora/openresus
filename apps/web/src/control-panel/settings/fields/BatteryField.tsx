import { Show } from "solid-js";

import { BatteryLevelViewSchema } from "@openresus/protocol";
import type { BatteryLevelView } from "@openresus/protocol";

import { useTranslator } from "../../../i18n/translator-context.js";
import { Select } from "../../../ui/Select.js";
import { Stepper } from "../../../ui/Stepper.js";
import styles from "./fields.module.css";

import type { FieldControlInput } from "./field-control-input.js";
import type { Component } from "solid-js";

/** Charge range of a battery in percent (the protocol's battery schema). */
const MIN_CHARGE_PERCENT = 0;
const MAX_CHARGE_PERCENT = 100;

type BatteryKind = BatteryLevelView["kind"];

const KINDS: readonly BatteryKind[] = ["charged", "unrecognised", "faulty", "absent"];

function batteryOf(value: FieldControlInput["value"]): BatteryLevelView {
  const parsed = BatteryLevelViewSchema.safeParse(value);
  return parsed.success ? parsed.data : { kind: "absent" };
}

function chargeOf(battery: BatteryLevelView): number {
  return battery.kind === "charged" ? battery.chargePercent : MAX_CHARGE_PERCENT;
}

function withKind(kind: BatteryKind, charge: number): BatteryLevelView {
  switch (kind) {
    case "charged":
      return { kind, chargePercent: charge };
    case "unrecognised":
    case "faulty":
    case "absent":
      return { kind };
    default: {
      const unexpected: never = kind;
      return unexpected;
    }
  }
}

function isKind(text: string): text is BatteryKind {
  return KINDS.some((kind) => kind === text);
}

/** A battery well: its state, and the charge while it is charged. */
export const BatteryField: Component<FieldControlInput> = (props) => {
  const { t } = useTranslator();
  const battery = (): BatteryLevelView => batteryOf(props.value);
  // The kinds the schema of the field allows; a model that allows them all offers all four (CC-10).
  const offered = (): readonly BatteryKind[] =>
    props.choices.length === 0
      ? KINDS
      : KINDS.filter((kind) => props.choices.some((choice) => choice.value === kind));
  const kindLabel = (kind: BatteryKind): string => t(`controlPanel.settings.battery.${kind}`);
  return (
    <div
      class={styles["row"]}
      role="group"
      aria-label={props.label}
      aria-describedby={props.describedBy}
    >
      <Select
        id={props.id}
        label={t("controlPanel.settings.battery.state")}
        labelHidden
        value={battery().kind}
        options={offered().map((kind) => ({ value: kind, label: kindLabel(kind) }))}
        disabled={props.disabled}
        invalid={props.invalid}
        onChange={(text) => {
          if (isKind(text)) {
            props.onChange(withKind(text, chargeOf(battery())));
          }
        }}
      />
      <Show when={battery().kind === "charged"}>
        <Stepper
          label={t("controlPanel.settings.battery.charge")}
          value={chargeOf(battery())}
          min={MIN_CHARGE_PERCENT}
          max={MAX_CHARGE_PERCENT}
          disabled={props.disabled}
          onChange={(percent) => {
            props.onChange(withKind("charged", percent));
          }}
        />
      </Show>
    </div>
  );
};
