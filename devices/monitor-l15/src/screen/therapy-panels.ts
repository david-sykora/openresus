import type { Translator } from "@openresus/i18n";

import { chargeProgress, pictureFlashOn } from "../machine/index.js";
import { THERAPY_LINES } from "./therapy-layout.js";

import type { MachineContext, TherapyPanelId } from "../machine/index.js";
import type { TherapyPanelProps } from "./panels/TherapyPanel.js";

/** The two lines and the bottom line of the charged panel (L15-MAN-014). */
function chargedLines(
  i18n: Translator,
  energyJ: number,
): Pick<TherapyPanelProps, "lines" | "firstBaseline" | "bottom"> {
  return {
    lines: [
      i18n.t("device.monitorL15.msg.availableEnergy", { energy: energyJ }),
      i18n.t("device.monitorL15.msg.pushShock"),
    ],
    firstBaseline: THERAPY_LINES.upper,
    bottom: i18n.t("device.monitorL15.msg.toCancelPushSpeedDial"),
  };
}

/** The text line of a connect panel, above the picture field (L15-MAN-011, L15-MAN-017). */
function connectLine(
  i18n: Translator,
  kind: "electrodes" | "cable",
): Pick<TherapyPanelProps, "lines" | "firstBaseline"> {
  return {
    lines: [
      kind === "electrodes"
        ? i18n.t("device.monitorL15.msg.connectElectrodes")
        : i18n.t("device.monitorL15.msg.connectCable"),
    ],
    firstBaseline: THERAPY_LINES.prompt,
  };
}

/**
 * The props of the Manual Mode panel of a therapy state (L15-SCR-128, 07-manual-therapy
 * "Panels"): the texts come from the catalogue, the energies and the running charge from the
 * machine. Pure: the same inputs give the same panel.
 *
 * @param panel - The panel that shows.
 * @param i18n - The translator of the session language.
 * @param context - The context of the machine.
 * @param nowMs - Clock time in milliseconds.
 * @returns The props of the panel.
 */
export function manualPanelProps(
  panel: TherapyPanelId,
  i18n: Translator,
  context: MachineContext,
  nowMs: number,
): TherapyPanelProps {
  const base = {
    title: i18n.t("device.monitorL15.msg.titleManualMode"),
    mode: "manual",
    shockCount: context.shockCount,
  } as const;
  const energyJ = context.therapy.chargeTargetJ;
  const flashOn = pictureFlashOn(context, panel, nowMs);
  switch (panel) {
    case "energySelect":
      return {
        ...base,
        lines: [i18n.t("device.monitorL15.msg.selectEnergy")],
        firstBaseline: THERAPY_LINES.prompt,
        energyBox: {
          value: i18n.t("device.monitorL15.msg.energyValue", { energy: context.settings.energyJ }),
        },
      };
    case "charging": {
      const progress = chargeProgress(context, nowMs);
      return {
        ...base,
        lines: [i18n.t("device.monitorL15.msg.chargingTo", { energy: energyJ })],
        firstBaseline: THERAPY_LINES.charging,
        bottomBaseline: THERAPY_LINES.bottomCharging,
        chargeBar: { fraction: progress.fraction, label: `${String(progress.storedJ)}J` },
        bottom: i18n.t("device.monitorL15.msg.toCancelPushSpeedDial"),
      };
    }
    case "charged":
    case "discharge":
      return {
        ...base,
        ...chargedLines(i18n, energyJ),
        shockBox: { triangleOn: panel === "discharge" || flashOn },
      };
    case "energyDelivered":
      return {
        ...base,
        lines: [i18n.t("device.monitorL15.msg.energyDelivered")],
        firstBaseline: THERAPY_LINES.single,
      };
    case "connectElectrodes":
      return {
        ...base,
        ...connectLine(i18n, "electrodes"),
        picture: { kind: "electrodes", flashOn },
      };
    case "connectCable":
      return { ...base, ...connectLine(i18n, "cable"), picture: { kind: "cable", flashOn } };
  }
}
