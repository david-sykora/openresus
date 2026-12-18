import type { Translator } from "@openresus/i18n";

import {
  aedPictureFlashOn,
  chargeProgress,
  cprCountdownText,
  initialCprPrompt,
} from "../machine/index.js";
import { THERAPY_LINES } from "./therapy-layout.js";

import type { AedPanelId, MachineContext } from "../machine/index.js";
import type { TherapyPanelProps } from "./panels/TherapyPanel.js";

/** The text of a message with a line break: the lines, top to bottom. */
function linesOf(text: string): readonly string[] {
  return text.split("\n");
}

/** The props of a panel with one centred line in the middle of the body. */
function singleLine(text: string): Pick<TherapyPanelProps, "lines" | "firstBaseline"> {
  return { lines: [text], firstBaseline: THERAPY_LINES.single };
}

/** The lines, the bar and the bottom line of the charging panels (SC-025, SC-026). */
function chargingPanel(
  i18n: Translator,
  context: MachineContext,
  nowMs: number,
  first: string,
): Pick<TherapyPanelProps, "lines" | "firstBaseline" | "chargeBar" | "bottom" | "bottomBaseline"> {
  const progress = chargeProgress(context, nowMs);
  return {
    lines: [first, i18n.t("device.monitorL15.msg.chargingTo", { energy: progress.targetJ })],
    firstBaseline: THERAPY_LINES.upper,
    chargeBar: { fraction: progress.fraction, label: `${String(progress.storedJ)}J` },
    bottom: i18n.t("device.monitorL15.msg.toCancelPushSpeedDial"),
    bottomBaseline: THERAPY_LINES.bottomCharging,
  };
}

/** The body of a panel of the connect prompts, the pictures flash from the panel on (SC-020, SC-021). */
function connectPanel(
  i18n: Translator,
  kind: "electrodes" | "cable",
  flashOn: boolean,
): Pick<TherapyPanelProps, "lines" | "firstBaseline" | "picture"> {
  return {
    lines: [
      i18n.t(
        kind === "electrodes"
          ? "device.monitorL15.msg.connectElectrodes"
          : "device.monitorL15.msg.connectCable",
      ),
    ],
    firstBaseline: THERAPY_LINES.prompt,
    picture: { kind, flashOn },
  };
}

/** The body of the panels of the CPR interval (SC-031, SC-032, SC-033). */
function cprPanel(
  i18n: Translator,
  context: MachineContext,
  nowMs: number,
  countdown: boolean,
): Pick<TherapyPanelProps, "lines" | "firstBaseline" | "timer" | "bottom"> {
  const label = {
    lines: [i18n.t("device.monitorL15.msg.startCpr")],
    firstBaseline: THERAPY_LINES.cprLabel,
  };
  if (!countdown) {
    return label;
  }
  const withTimer = { ...label, timer: cprCountdownText(context, nowMs) };
  return initialCprPrompt(context)
    ? { ...withTimer, bottom: i18n.t("device.monitorL15.msg.ifWitnessedPushAnalyze") }
    : withTimer;
}

/** The prompt of the pulse check that shows (SC-034, L15-AED-053). */
function pulsePrompt(
  i18n: Translator,
  context: MachineContext,
): Pick<TherapyPanelProps, "lines" | "firstBaseline"> {
  switch (context.therapy.pulsePrompts.at(0)) {
    case "ifNoPulseStartCpr":
      return singleLine(i18n.t("device.monitorL15.msg.ifNoPulseStartCpr"));
    case "ifNoPulsePushAnalyze":
      return singleLine(i18n.t("device.monitorL15.msg.ifNoPulsePushAnalyze"));
    case "checkForPulse":
    case undefined:
      return singleLine(i18n.t("device.monitorL15.msg.checkForPulse"));
  }
}

/** The panels that are only text lines (SC-022, SC-023, SC-024, SC-028, SC-029, SC-030). */
type PlainPanelId = Extract<
  AedPanelId,
  "pushAnalyze" | "analyzing" | "motion" | "disarming" | "energyDelivered" | "noShockAdvised"
>;

type ChargePanelId = Extract<AedPanelId, "shockAdvised" | "chargeComplete" | "charged">;

function isChargePanel(panel: AedPanelId): panel is ChargePanelId {
  return panel === "shockAdvised" || panel === "chargeComplete" || panel === "charged";
}

type CprPanelId = Extract<AedPanelId, "cprStart" | "cprCountdown">;

function isCprPanel(panel: AedPanelId): panel is CprPanelId {
  return panel === "cprStart" || panel === "cprCountdown";
}

/** The body of a panel that is only text lines. */
function plainPanel(
  panel: PlainPanelId,
  i18n: Translator,
): Pick<TherapyPanelProps, "lines" | "firstBaseline"> {
  switch (panel) {
    case "analyzing":
      return singleLine(i18n.t("device.monitorL15.msg.analyzingStandClear"));
    case "motion":
      return {
        lines: linesOf(i18n.t("device.monitorL15.msg.motionDetected")),
        firstBaseline: THERAPY_LINES.motion,
      };
    case "disarming":
      return singleLine(i18n.t("device.monitorL15.msg.disarming"));
    case "energyDelivered":
      return singleLine(i18n.t("device.monitorL15.msg.energyDelivered"));
    case "noShockAdvised":
      return singleLine(i18n.t("device.monitorL15.msg.noShockAdvised"));
    case "pushAnalyze":
      return singleLine(i18n.t("device.monitorL15.msg.pushAnalyze"));
  }
}

/** The body of the panels of the charge: SC-025, SC-026 and SC-027. */
function chargeBody(
  panel: ChargePanelId,
  i18n: Translator,
  context: MachineContext,
  nowMs: number,
): Partial<TherapyPanelProps> {
  switch (panel) {
    case "shockAdvised":
      return chargingPanel(i18n, context, nowMs, i18n.t("device.monitorL15.msg.shockAdvised"));
    case "chargeComplete":
      return chargingPanel(
        i18n,
        context,
        nowMs,
        i18n.t("device.monitorL15.msg.availableEnergy", { energy: context.therapy.chargeTargetJ }),
      );
    case "charged":
      return {
        lines: linesOf(i18n.t("device.monitorL15.msg.standClearPushShock")),
        firstBaseline: THERAPY_LINES.upper,
        shockBox: { triangleOn: aedPictureFlashOn(context, panel, nowMs) },
        bottom: i18n.t("device.monitorL15.msg.toCancelPushSpeedDial"),
      };
  }
}

/**
 * The props of the AED Mode panel of an AED state (L15-SCR-128, 06-aed "Panels"): the texts come
 * from the catalogue, the energies, the running charge and the countdown from the machine. Pure:
 * the same inputs give the same panel.
 *
 * @param panel - The panel that shows.
 * @param i18n - The translator of the session language.
 * @param context - The context of the machine.
 * @param nowMs - Clock time in milliseconds.
 * @returns The props of the panel.
 */
export function aedPanelProps(
  panel: AedPanelId,
  i18n: Translator,
  context: MachineContext,
  nowMs: number,
): TherapyPanelProps {
  const base = {
    title: i18n.t("device.monitorL15.msg.titleAedMode"),
    mode: "aed",
    shockCount: context.shockCount,
  } as const;
  if (isChargePanel(panel)) {
    return { ...base, ...chargeBody(panel, i18n, context, nowMs) };
  }
  if (isCprPanel(panel)) {
    return { ...base, ...cprPanel(i18n, context, nowMs, panel === "cprCountdown") };
  }
  if (panel === "pulseCheck") {
    return { ...base, ...pulsePrompt(i18n, context) };
  }
  if (panel === "connectCable" || panel === "connectElectrodes") {
    const kind = panel === "connectCable" ? "cable" : "electrodes";
    return { ...base, ...connectPanel(i18n, kind, aedPictureFlashOn(context, panel, nowMs)) };
  }
  return { ...base, ...plainPanel(panel, i18n) };
}
