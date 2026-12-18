import { For } from "solid-js";

import type { Translator } from "@openresus/i18n";
import { PresetIdSchema, RhythmIdSchema } from "@openresus/protocol";
import type { InstructorCommand, PatientSnapshot } from "@openresus/protocol";

import { useTranslator } from "../i18n/translator-context.js";
import { DECISION_CHOICES, decisionCommand, parseDecisionChoice } from "./device-controls.js";
import { SENSOR_IDS, attachmentCommand, isAttached } from "./instructor-sensors.js";
import styles from "./InstructorControls.module.css";

import type { DecisionChoice } from "./device-controls.js";
import type { InstructorCatalogues } from "./instructor-catalogues.js";
import type { SensorId } from "./instructor-sensors.js";
import type { Accessor, Component } from "solid-js";

/** Props of the controls: what the patient looks like now and where a command goes. */
export interface InstructorControlProps {
  /** The latest patient snapshot; `undefined` before the first one. */
  readonly snapshot: Accessor<PatientSnapshot | undefined>;
  /** Sends a command to the session. */
  readonly send: (command: InstructorCommand) => void;
}

/** Props of {@link CatalogueControls}. */
export interface CatalogueControlProps {
  /** The lists to choose from; empty until they are loaded. */
  readonly catalogues: Accessor<InstructorCatalogues | undefined>;
  /** Sends a command to the session. */
  readonly send: (command: InstructorCommand) => void;
}

/** The text of a sensor name. */
function sensorLabel(translator: Translator, sensor: SensorId): string {
  switch (sensor) {
    case "ecgLeads":
      return translator.t("common.dev.instructor.sensor.ecgLeads");
    case "pads":
      return translator.t("common.dev.instructor.sensor.pads");
    case "spo2Probe":
      return translator.t("common.dev.instructor.sensor.spo2Probe");
    case "nibpCuff":
      return translator.t("common.dev.instructor.sensor.nibpCuff");
    case "co2Line":
      return translator.t("common.dev.instructor.sensor.co2Line");
    case "tempProbe":
      return translator.t("common.dev.instructor.sensor.tempProbe");
  }
}

/** One button per sensor that attaches it, or detaches it while it is attached. */
export const SensorButtons: Component<InstructorControlProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  return (
    <section class={styles["section"]} aria-labelledby="dev-instructor-sensors">
      <h2 id="dev-instructor-sensors">{t("common.dev.instructor.sensors")}</h2>
      <For each={SENSOR_IDS}>
        {(sensor) => {
          const attached = (): boolean => {
            const current = props.snapshot();
            return current !== undefined && isAttached(current.attachments, sensor);
          };
          return (
            <button
              type="button"
              class={styles["button"]}
              onClick={() => {
                props.send(attachmentCommand(sensor, !attached()));
              }}
            >
              {t(attached() ? "common.dev.instructor.detach" : "common.dev.instructor.attach", {
                sensor: sensorLabel(translator, sensor),
              })}
            </button>
          );
        }}
      </For>
    </section>
  );
};

/** The rhythm and preset lists, each with a button that sends the chosen entry. */
export const CatalogueControls: Component<CatalogueControlProps> = (props) => {
  const { t } = useTranslator();
  let rhythmSelect: HTMLSelectElement | undefined;
  let presetSelect: HTMLSelectElement | undefined;
  const setRhythm = (): void => {
    const rhythmId = RhythmIdSchema.safeParse(rhythmSelect?.value);
    if (rhythmId.success) {
      props.send({ type: "setRhythm", rhythmId: rhythmId.data });
    }
  };
  const applyPreset = (): void => {
    const presetId = PresetIdSchema.safeParse(presetSelect?.value);
    if (presetId.success) {
      props.send({ type: "applyPreset", presetId: presetId.data, transitionMs: 0 });
    }
  };
  return (
    <>
      <section class={styles["section"]} aria-labelledby="dev-instructor-rhythm">
        <h2 id="dev-instructor-rhythm">{t("common.dev.instructor.rhythm.title")}</h2>
        <label>
          {t("common.dev.instructor.rhythm.choose")}
          <select
            class={styles["select"]}
            ref={(element) => {
              rhythmSelect = element;
            }}
          >
            <For each={props.catalogues()?.rhythms ?? []}>
              {(rhythm) => <option value={rhythm.id}>{rhythm.id}</option>}
            </For>
          </select>
        </label>
        <button type="button" class={styles["button"]} onClick={setRhythm}>
          {t("common.dev.instructor.rhythm.set")}
        </button>
      </section>
      <section class={styles["section"]} aria-labelledby="dev-instructor-preset">
        <h2 id="dev-instructor-preset">{t("common.dev.instructor.preset.title")}</h2>
        <label>
          {t("common.dev.instructor.preset.choose")}
          <select
            class={styles["select"]}
            ref={(element) => {
              presetSelect = element;
            }}
          >
            <For each={props.catalogues()?.presets ?? []}>
              {(preset) => <option value={preset.id}>{preset.id}</option>}
            </For>
          </select>
        </label>
        <button type="button" class={styles["button"]} onClick={applyPreset}>
          {t("common.dev.instructor.preset.apply")}
        </button>
      </section>
    </>
  );
};

/** A button that starts CPR, or stops it while the patient has chest compressions. */
export const CprButton: Component<InstructorControlProps> = (props) => {
  const { t } = useTranslator();
  const running = (): boolean => props.snapshot()?.flags.cprInProgress === true;
  return (
    <section class={styles["section"]} aria-labelledby="dev-instructor-cpr">
      <h2 id="dev-instructor-cpr">{t("common.dev.instructor.cpr.title")}</h2>
      <button
        type="button"
        class={styles["button"]}
        onClick={() => {
          props.send({ type: "setFlags", flags: { cprInProgress: !running() } });
        }}
      >
        {running() ? t("common.dev.instructor.cpr.stop") : t("common.dev.instructor.cpr.start")}
      </button>
    </section>
  );
};

/** A button that starts patient motion, or stops it while the patient moves. */
export const MotionButton: Component<InstructorControlProps> = (props) => {
  const { t } = useTranslator();
  const moving = (): boolean => props.snapshot()?.flags.motion === true;
  return (
    <section class={styles["section"]} aria-labelledby="dev-instructor-motion">
      <h2 id="dev-instructor-motion">{t("common.dev.instructor.motion.title")}</h2>
      <button
        type="button"
        class={styles["button"]}
        onClick={() => {
          props.send({ type: "setFlags", flags: { motion: !moving() } });
        }}
      >
        {moving()
          ? t("common.dev.instructor.motion.stop")
          : t("common.dev.instructor.motion.start")}
      </button>
    </section>
  );
};

/** The text of a choice for the next analysis decision. */
function decisionLabel(translator: Translator, choice: DecisionChoice): string {
  switch (choice) {
    case "auto":
      return translator.t("common.dev.instructor.decision.auto");
    case "shock":
      return translator.t("common.dev.instructor.decision.shock");
    case "noShock":
      return translator.t("common.dev.instructor.decision.noShock");
  }
}

/** Props of {@link DecisionControl}. */
export interface DecisionControlProps {
  /** Sends a command to the session. */
  readonly send: (command: InstructorCommand) => void;
}

/** A list of `auto`, `shock` and `noShock` and a button that tells the next analysis what to decide. */
export const DecisionControl: Component<DecisionControlProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  let select: HTMLSelectElement | undefined;
  const setDecision = (): void => {
    const choice = parseDecisionChoice(select?.value);
    if (choice !== undefined) {
      props.send(decisionCommand(choice));
    }
  };
  return (
    <section class={styles["section"]} aria-labelledby="dev-instructor-decision">
      <h2 id="dev-instructor-decision">{t("common.dev.instructor.decision.title")}</h2>
      <label>
        {t("common.dev.instructor.decision.choose")}
        <select
          class={styles["select"]}
          ref={(element) => {
            select = element;
          }}
        >
          <For each={DECISION_CHOICES}>
            {(choice) => <option value={choice}>{decisionLabel(translator, choice)}</option>}
          </For>
        </select>
      </label>
      <button type="button" class={styles["button"]} onClick={setDecision}>
        {t("common.dev.instructor.decision.set")}
      </button>
    </section>
  );
};
