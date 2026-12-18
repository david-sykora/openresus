import { For, Show, createMemo, createSignal } from "solid-js";

import { DeviceInstanceIdSchema } from "@openresus/protocol";
import type { DeviceInstanceId, InstructorCommand, SessionDevice } from "@openresus/protocol";

import { useTranslator } from "../i18n/translator-context.js";
import {
  BATTERY_WELLS,
  auxPowerCommand,
  batteryLevelCommand,
  batteryRemoveCommand,
  selectedDevice,
  shortInstanceId,
  therapyCableCommand,
} from "./device-controls.js";
import styles from "./InstructorControls.module.css";

import type { BatteryWell } from "./device-controls.js";
import type { Accessor, Component } from "solid-js";

/** Props of the device controls: the devices of the session and where a command goes. */
export interface DeviceControlProps {
  /** The devices that joined the session. */
  readonly devices: Accessor<readonly SessionDevice[]>;
  /** Sends a command to the session. */
  readonly send: (command: InstructorCommand) => void;
}

/** Props of the controls of the device that is chosen. */
interface ChosenDeviceProps {
  /** The device the commands go to. */
  readonly deviceInstanceId: DeviceInstanceId;
  readonly send: (command: InstructorCommand) => void;
}

/** Props of a button that sends one command. */
interface CommandButtonProps {
  readonly label: string;
  readonly onPress: () => void;
}

/** Props of the controls of one battery well. */
interface BatteryWellProps extends ChosenDeviceProps {
  readonly well: BatteryWell;
}

/** A button that sends one command. */
const CommandButton: Component<CommandButtonProps> = (props) => (
  <button
    type="button"
    class={styles["button"]}
    onClick={() => {
      props.onPress();
    }}
  >
    {props.label}
  </button>
);

/** The level input of one battery well with a button that sets it and one that removes the battery. */
const BatteryWellControls: Component<BatteryWellProps> = (props) => {
  const { t } = useTranslator();
  let input: HTMLInputElement | undefined;
  const setLevel = (): void => {
    const command = batteryLevelCommand(props.deviceInstanceId, props.well, input?.value ?? "");
    if (command !== undefined) {
      props.send(command);
    }
  };
  return (
    <>
      <label>
        {t("common.dev.instructor.battery.level", { well: props.well })}
        <input
          type="number"
          min="0"
          max="100"
          class={styles["select"]}
          ref={(element) => {
            input = element;
          }}
        />
      </label>
      <CommandButton
        label={t("common.dev.instructor.battery.set", { well: props.well })}
        onPress={setLevel}
      />
      <CommandButton
        label={t("common.dev.instructor.battery.remove", { well: props.well })}
        onPress={() => {
          props.send(batteryRemoveCommand(props.deviceInstanceId, props.well));
        }}
      />
    </>
  );
};

/** The conditions of one device: therapy cable, auxiliary power and the two batteries. */
const ConditionControls: Component<ChosenDeviceProps> = (props) => {
  const { t } = useTranslator();
  return (
    <>
      <section class={styles["section"]} aria-labelledby="dev-instructor-cable">
        <h2 id="dev-instructor-cable">{t("common.dev.instructor.cable.title")}</h2>
        <CommandButton
          label={t("common.dev.instructor.cable.connect")}
          onPress={() => {
            props.send(therapyCableCommand(props.deviceInstanceId, true));
          }}
        />
        <CommandButton
          label={t("common.dev.instructor.cable.fault")}
          onPress={() => {
            props.send(therapyCableCommand(props.deviceInstanceId, false));
          }}
        />
      </section>
      <section class={styles["section"]} aria-labelledby="dev-instructor-aux">
        <h2 id="dev-instructor-aux">{t("common.dev.instructor.aux.title")}</h2>
        <CommandButton
          label={t("common.dev.instructor.aux.on")}
          onPress={() => {
            props.send(auxPowerCommand(props.deviceInstanceId, true));
          }}
        />
        <CommandButton
          label={t("common.dev.instructor.aux.off")}
          onPress={() => {
            props.send(auxPowerCommand(props.deviceInstanceId, false));
          }}
        />
      </section>
      <section class={styles["section"]} aria-labelledby="dev-instructor-battery">
        <h2 id="dev-instructor-battery">{t("common.dev.instructor.battery.title")}</h2>
        <For each={BATTERY_WELLS}>
          {(well) => (
            <BatteryWellControls
              deviceInstanceId={props.deviceInstanceId}
              well={well}
              send={props.send}
            />
          )}
        </For>
      </section>
    </>
  );
};

/**
 * A selector of the devices that joined the session, and for the chosen one the controls of its
 * therapy cable, auxiliary power and battery wells. Until a device has joined there is
 * nothing to choose.
 */
export const DeviceControls: Component<DeviceControlProps> = (props) => {
  const { t } = useTranslator();
  const [chosen, setChosen] = createSignal<DeviceInstanceId | undefined>(undefined);
  const device = createMemo(() => selectedDevice(props.devices(), chosen()));
  const choose = (value: string): void => {
    const parsed = DeviceInstanceIdSchema.safeParse(value);
    if (parsed.success) {
      setChosen(parsed.data);
    }
  };
  return (
    <>
      <section class={styles["section"]} aria-labelledby="dev-instructor-device">
        <h2 id="dev-instructor-device">{t("common.dev.instructor.device.title")}</h2>
        <Show
          when={props.devices().length > 0}
          fallback={<p>{t("common.dev.instructor.device.none")}</p>}
        >
          <label>
            {t("common.dev.instructor.device.choose")}
            <select
              class={styles["select"]}
              onChange={(event) => {
                choose(event.currentTarget.value);
              }}
            >
              <For each={props.devices()}>
                {(entry) => (
                  <option
                    value={entry.deviceInstanceId}
                    selected={entry.deviceInstanceId === device()?.deviceInstanceId}
                  >
                    {t("common.dev.instructor.device.option", {
                      deviceId: entry.deviceId,
                      instance: shortInstanceId(entry.deviceInstanceId),
                      state: t(
                        entry.connected
                          ? "common.dev.instructor.device.connected"
                          : "common.dev.instructor.device.disconnected",
                      ),
                    })}
                  </option>
                )}
              </For>
            </select>
          </label>
        </Show>
      </section>
      <Show keyed when={device()?.deviceInstanceId}>
        {(deviceInstanceId) => (
          <ConditionControls deviceInstanceId={deviceInstanceId} send={props.send} />
        )}
      </Show>
    </>
  );
};
