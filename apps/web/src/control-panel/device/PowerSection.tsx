import { Index, Show } from "solid-js";

import type { Translator, TranslationKey } from "@openresus/i18n";
import type { ConditionBatterySlot, MonitorConditionsView } from "@openresus/protocol";

import { titleText } from "../../device-host/title-text.js";
import { useTranslator } from "../../i18n/translator-context.js";
import { Card } from "../../ui/Card.js";
import { Select } from "../../ui/Select.js";
import { Switch } from "../../ui/Switch.js";
import { BATTERY_LEVEL_OPTIONS, batteryOptionOf, parseBatteryLevel } from "./battery-levels.js";
import { wellOfSlotIndex } from "./device-commands.js";
import { batteryLabelOf } from "./device-labels.js";
import { DeviceCardTitle } from "./DeviceCardTitle.js";
import styles from "./PowerSection.module.css";
import { reportedBatteryText, reportedLevelOf, reportedMainsText } from "./reported-power.js";

import type { SelectOption } from "../../ui/Select.js";
import type { BatterySelectLevel } from "./battery-levels.js";
import type { BatteryWell } from "./device-commands.js";
import type { ReportedPower } from "./reported-power.js";
import type { Component } from "solid-js";

/** Props of the power column (DV-04). */
export interface PowerSectionProps {
  /** The conditions view; one battery select is shown per slot, in slot order. */
  readonly conditions: MonitorConditionsView;
  /**
   * What the device reports in its status: the level of each slot is shown under its select and
   * mains under the switch, so a simulated drain is visible beside the level that was set (DV-04).
   */
  readonly reported: ReportedPower;
  /** The label of each slot by slot key, from the device definition; a slot without one shows its key. */
  readonly slotLabelKeys: Readonly<Record<string, TranslationKey>> | undefined;
  readonly disabled: boolean;
  readonly busy: boolean;
  /** The level texts carry the MonitorL15 hint words; `false` shows plain percentages (CC-05). */
  readonly levelHints: boolean;
  /**
   * The model has a mains connection, so the switch and the line under it are shown; `false` for
   * MonitorG1 (OQ-2600, G1-PWR-003). A model with neither a battery slot nor mains has no power card.
   * The switch is shown when absent.
   */
  readonly mains?: boolean | undefined;
  /** The name of the controlled device, shown after the title in the head of the card (PV-09, MX-74). */
  readonly deviceName?: string | undefined;
  /** The device is not connected: the card says "Available after the device connects" (MX-74). */
  readonly unavailable?: boolean | undefined;
  readonly onBattery: (well: BatteryWell, level: BatterySelectLevel) => void;
  readonly onMains: (on: boolean) => void;
}

/**
 * Whether the power section shows anything: a battery slot or a mains connection (`mains` is shown
 * when absent). A model with neither (MonitorG1) has no power card (OQ-2600).
 */
export function hasPowerRows(
  conditions: MonitorConditionsView,
  mains: boolean | undefined,
): boolean {
  return mains !== false || conditions.batteries.length > 0;
}

function batteryOptions(t: Translator["t"], hints: boolean): readonly SelectOption[] {
  return [
    { value: "", label: t("controlPanel.device.batteryUnset") },
    ...BATTERY_LEVEL_OPTIONS.map((level) => ({
      value: String(level),
      label: batteryLabelOf(t, level, hints),
    })),
  ];
}

interface BatterySelectProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly disabled: boolean;
  readonly options: readonly SelectOption[];
  /** Id of the line with the level the device reports, when there is one. */
  readonly describedBy: string | undefined;
  readonly onChange: (value: string) => void;
}

const BatterySelect: Component<BatterySelectProps> = (props) => {
  return (
    <Select
      id={props.id}
      block
      label={props.label}
      value={props.value}
      disabled={props.disabled}
      options={props.options}
      describedBy={props.describedBy}
      onChange={props.onChange}
    />
  );
};

/** Props of {@link SlotSelect}. */
interface SlotSelectProps {
  readonly slot: ConditionBatterySlot;
  /** The line with the level the device reports for the slot; `undefined` while it reports none. */
  readonly reportedText: string | undefined;
  /** Position of the slot in the view; the instructor's well is this plus one. The select of a position stays when the view changes. */
  readonly index: number;
  readonly label: string;
  readonly disabled: boolean;
  readonly options: readonly SelectOption[];
  readonly onBattery: (well: BatteryWell, level: BatterySelectLevel) => void;
}

/** The battery select of one slot and, under it, the level the device reports (DV-04). */
const SlotSelect: Component<SlotSelectProps> = (props) => {
  const id = (): string => `device-battery-${String(props.index + 1)}`;
  const reportedId = (): string => `${id()}-reported`;
  return (
    <div class={styles["slot"]}>
      <BatterySelect
        id={id()}
        label={props.label}
        value={batteryOptionOf(props.slot.level)}
        disabled={props.disabled}
        options={props.options}
        describedBy={props.reportedText === undefined ? undefined : reportedId()}
        onChange={(value) => {
          const level = parseBatteryLevel(value);
          const well = wellOfSlotIndex(props.index);
          if (level !== undefined && well !== undefined) {
            props.onBattery(well, level);
          }
        }}
      />
      <Show when={props.reportedText}>
        {(text) => (
          <p class={styles["reported"]} id={reportedId()}>
            {text()}
          </p>
        )}
      </Show>
    </div>
  );
};

/** Props of {@link MainsRow}. */
interface MainsRowProps {
  readonly on: boolean;
  readonly disabled: boolean;
  /** The line with what the device reports of the mains; `undefined` while it reports none. */
  readonly reported: string | undefined;
  readonly onChange: (on: boolean) => void;
}

/** The "Mains" switch and, under it, what the device reports (DV-04). */
const MainsRow: Component<MainsRowProps> = (props) => {
  const { t } = useTranslator();
  return (
    <>
      <Switch
        label={t("controlPanel.device.mains")}
        hint={props.on ? t("controlPanel.device.toggleOn") : t("controlPanel.device.toggleOff")}
        hintTone={props.on ? "ok" : undefined}
        checked={props.on}
        disabled={props.disabled}
        onChange={() => {
          props.onChange(!props.on);
        }}
      />
      <Show when={props.reported}>{(text) => <p class={styles["reported"]}>{text()}</p>}</Show>
    </>
  );
};

/**
 * Battery selects, one per slot of the view, and the mains toggle (DV-04). Under each select and
 * under the switch a muted line says what the device reports, while it reports it (DV-04). A model
 * without mains has no toggle, and a model with neither a battery slot nor mains has no card
 * (OQ-2600).
 */
export const PowerSection: Component<PowerSectionProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  const mainsOn = (): boolean => props.conditions.mains === true;
  const hasMains = (): boolean => props.mains !== false;
  const selectDisabled = (): boolean => props.disabled || props.busy;
  const options = (): readonly SelectOption[] => batteryOptions(t, props.levelHints);
  const labelKeys = (): ReadonlyMap<string, TranslationKey> =>
    new Map(Object.entries(props.slotLabelKeys ?? {}));
  const labelOf = (slot: string): string => {
    const key = labelKeys().get(slot);
    return key === undefined ? slot : titleText(translator, key);
  };
  const reportedTextOf = (slot: string): string | undefined => {
    const level = reportedLevelOf(props.reported, slot);
    return level === undefined ? undefined : reportedBatteryText(t, level);
  };
  const reportedMains = (): string | undefined =>
    props.reported.mains === undefined ? undefined : reportedMainsText(t, props.reported.mains);
  return (
    <Show when={hasPowerRows(props.conditions, props.mains)}>
      <Card
        variant="flat"
        title={t("controlPanel.device.power")}
        titleHidden={props.deviceName !== undefined}
      >
        <Show when={props.deviceName}>
          {(name) => <DeviceCardTitle title={t("controlPanel.device.power")} name={name()} />}
        </Show>
        <Show when={props.unavailable === true}>
          <p class={styles["reported"]}>{t("controlPanel.device.afterConnect")}</p>
        </Show>
        <Index each={props.conditions.batteries}>
          {(slot, index) => (
            <SlotSelect
              slot={slot()}
              reportedText={reportedTextOf(slot().slot)}
              index={index}
              label={labelOf(slot().slot)}
              disabled={selectDisabled()}
              options={options()}
              onBattery={props.onBattery}
            />
          )}
        </Index>
        <Show when={hasMains()}>
          <MainsRow
            on={mainsOn()}
            disabled={props.disabled || props.busy}
            reported={reportedMains()}
            onChange={props.onMains}
          />
        </Show>
      </Card>
    </Show>
  );
};
