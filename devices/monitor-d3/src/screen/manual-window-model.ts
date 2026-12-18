import type { Translator } from "@openresus/i18n";

import { messageText } from "../messages/message-text.js";
import { plainText } from "../plain-text.js";
import { impedanceReadingOf } from "../therapy/impedance.js";
import { syncBoxLitAt } from "../therapy/therapy-edges.js";
import { wrapPrompt } from "./prompt-wrap.js";
import {
  CHARGED_FIRST_TOP,
  CHARGED_SECOND_TOP,
  CHARGE_BAR_WIDTH,
  CHARGING_PROMPT_TOP,
  DELIVERED_FIRST_TOP,
  DELIVERED_SECOND_TOP,
  PROMPT_LIMIT_PX,
  READY_NOTICE_TOP,
  READY_NUMBER_TOP,
  READY_PROMPT_TOP,
  REFUSED_FIRST_TOP,
  REFUSED_PITCH,
  SINGLE_MESSAGE_TOP,
} from "./therapy-layout.js";

import type { MachineContext } from "../machine/context.js";
import type { MessageKey } from "../messages/message-catalogue.js";
import type { ChargeState } from "../therapy/charge-model.js";
import type { ImpedanceColour, ImpedanceReading } from "../therapy/impedance.js";

/** One line of the prompt: its text, the cap top and whether it is a prompt (bold black), a sub-prompt (regular black, the second line of the AED charging display) or a note (small grey). */
export interface PromptLineView {
  readonly text: string;
  /** The cap top relative to the top of the window. */
  readonly capTop: number;
  readonly look: "prompt" | "subPrompt" | "note";
}

/** The energy number of the ready state: large, orange. */
export interface EnergyNumberView {
  readonly text: string;
  readonly capTop: number;
}

/** The contact impedance indicator as drawn (D3-MAN-050 to D3-MAN-053). */
export interface ImpedanceView {
  /** The colour of each of the three circles. */
  readonly circles: readonly [ImpedanceColour, ImpedanceColour, ImpedanceColour];
  /** `80Ω` or `---`. */
  readonly text: string;
  readonly colour: ImpedanceColour;
}

/** The `SYNC` label (D3-SYN-004, D3-SYN-005): the text is always there, the box is lit in its phase. */
export interface SyncLabelView {
  readonly text: string;
  readonly lit: boolean;
}

/** `Energy:` or `Shocks:` with its value (D3-MAN-011, D3-MAN-014). */
export interface InfoLineView {
  readonly label: string;
  readonly value: string;
  /** The energy while charged is drawn in `energyCharged`. */
  readonly charged: boolean;
}

/** What the Manual Defib therapy window draws besides its frame and `Manual` (07, 08). */
export interface ManualWindowView {
  readonly lines: readonly PromptLineView[];
  readonly energyNumber: EnergyNumberView | undefined;
  /** The filled width of the charge bar in px, 0 to 400, or `undefined` while no bar shows (D3-MAN-027, D3-MAN-028). */
  readonly barFillPx: number | undefined;
  /** The pads tile shows below `Manual` while charged (D3-MAN-034). */
  readonly padsTile: boolean;
  readonly energy: InfoLineView;
  readonly shocks: InfoLineView;
  readonly impedance: ImpedanceView | undefined;
  readonly sync: SyncLabelView | undefined;
}

/** The text of a message key; `{n}` takes the energy of `Charging to <n> J` and of `<n> J Delivered`. */
export function textOf(key: MessageKey, i18n: Translator, n: string): string {
  if (key === "chargingTo") {
    return i18n.t("device.monitorD3.msg.chargingTo", { n });
  }
  return key === "energyDelivered"
    ? i18n.t("device.monitorD3.msg.energyDelivered", { n })
    : messageText(key, i18n);
}

/** The keys that are drawn as the small grey note (D3-MAN-013, D3-MAN-044, D3-SYN-011). */
export const NOTE_KEYS: readonly MessageKey[] = [
  "energyChangedRecharge",
  "rWaveNotDetected",
  "energyDelivered",
];

/** The cap tops of the lines of a prompt by its first key: the ready state, charging, charged and the two timed messages. */
const TOPS_BY_FIRST_KEY: ReadonlyMap<MessageKey, readonly number[]> = new Map([
  ["selectEnergy", [READY_PROMPT_TOP, READY_NOTICE_TOP]],
  ["chargingTo", [CHARGING_PROMPT_TOP]],
  ["doNotTouchPatient", [CHARGED_FIRST_TOP, CHARGED_SECOND_TOP]],
  ["chargeRemoved", [SINGLE_MESSAGE_TOP]],
  ["shockDelivered", [DELIVERED_FIRST_TOP, DELIVERED_SECOND_TOP]],
]);

/** The lines of `Impedance Too High, Shock Not Delivered`: wrapped at the last space that keeps a line inside `therapyPrompt` (D3-MAN-045). */
export function refusalLinesOf(text: string): readonly PromptLineView[] {
  return wrapPrompt(text, PROMPT_LIMIT_PX).map((line, index) => ({
    text: line,
    capTop: REFUSED_FIRST_TOP + index * REFUSED_PITCH,
    look: "prompt",
  }));
}

/** The texts of the keys: `{n}` is the energy of the charge or the selection, and the energy of the delivered shock with one decimal (D3-MAN-044). */
function textsOf(
  keys: readonly MessageKey[],
  context: MachineContext,
  i18n: Translator,
): readonly string[] {
  const { charge, manual } = context.therapy;
  const delivered = manual?.message?.energyJ?.toFixed(1) ?? "";
  const energy = String(charge?.energyJ ?? manual?.energyJ ?? "");
  return keys.map((key) => textOf(key, i18n, key === "energyDelivered" ? delivered : energy));
}

/** The lines of the prompt for a list of keys, each at its cap top (D3-MSG-009: one catalogue entry per line). */
function linesOf(
  keys: readonly MessageKey[],
  context: MachineContext,
  i18n: Translator,
): readonly PromptLineView[] {
  const texts = textsOf(keys, context, i18n);
  if (keys.includes("impedanceTooHigh")) {
    return refusalLinesOf(texts[0] ?? "");
  }
  const tops = TOPS_BY_FIRST_KEY.get(keys[0] ?? "selectEnergy") ?? [];
  return texts.map((text, index) => ({
    text,
    capTop: tops.at(index) ?? 0,
    look: NOTE_KEYS.includes(keys.at(index) ?? "selectEnergy") ? "note" : "prompt",
  }));
}

/** The fill of the charge bar in px at a time (D3-MAN-028): empty at the press, full at charge done, linear in between. */
export function barFillOf(charge: ChargeState, nowMs: number): number {
  const share = (nowMs - charge.startedAtMs) / (charge.doneAtMs - charge.startedAtMs);
  return Math.round(CHARGE_BAR_WIDTH * Math.min(1, Math.max(0, share)));
}

/** The circles and the value of the indicator for a reading (D3-MAN-052, D3-MAN-053). */
function impedanceViewOf(reading: ImpedanceReading): ImpedanceView {
  const circle = (index: number): ImpedanceColour =>
    reading.circle === index ? reading.colour : "white";
  return {
    circles: [circle(0), circle(1), circle(2)],
    text: reading.ohm === undefined ? "---" : `${String(reading.ohm)}Ω`,
    colour: reading.colour,
  };
}

/** The indicator the setup shows (D3-SET-455): `undefined` with the field off, the place stays empty. */
export function impedanceOf(context: MachineContext): ImpedanceView | undefined {
  return context.profile.manual.impedanceIndicator
    ? impedanceViewOf(
        impedanceReadingOf({
          therapyCable: context.therapyCable,
          padsOn: context.patient?.attachments.pads === true,
          ohm: context.padImpedanceOhm,
        }),
      )
    : undefined;
}

/** `Energy:` and `Shocks:` with their values (D3-MAN-011, D3-MAN-014). */
function infoLinesOf(
  context: MachineContext,
  energyJ: number,
  i18n: Translator,
): Pick<ManualWindowView, "energy" | "shocks"> {
  return {
    energy: {
      label: plainText(i18n, "device.monitorD3.screen.energy"),
      value: `${String(energyJ)}J`,
      charged: context.therapy.charge?.phase === "charged",
    },
    shocks: {
      label: plainText(i18n, "device.monitorD3.screen.shocks"),
      value: String(context.therapy.shocks),
      charged: false,
    },
  };
}

/**
 * The Manual Defib window contents (07, 08) from the machine context, the clock and the language:
 * a pure function of them (UI-41).
 *
 * @param context - The context of the machine.
 * @param keys - The keys the message model selected for the therapy prompt (D3-MSG-005).
 * @param nowMs - The session clock.
 * @param i18n - The translator of the screen language.
 * @returns The contents, or `undefined` outside Manual Defib mode.
 */
export function manualWindowOf(
  context: MachineContext,
  keys: readonly MessageKey[],
  nowMs: number,
  i18n: Translator,
): ManualWindowView | undefined {
  const { manual, charge } = context.therapy;
  if (manual === undefined) {
    return undefined;
  }
  const ready = charge === undefined && keys[0] === "selectEnergy";
  return {
    lines: linesOf(keys, context, i18n),
    energyNumber: ready ? { text: String(manual.energyJ), capTop: READY_NUMBER_TOP } : undefined,
    barFillPx: charge?.phase === "charging" ? barFillOf(charge, nowMs) : undefined,
    padsTile: charge?.phase === "charged",
    ...infoLinesOf(context, manual.energyJ, i18n),
    impedance: impedanceOf(context),
    sync: manual.sync.on
      ? {
          text: plainText(i18n, "device.monitorD3.screen.sync"),
          lit: syncBoxLitAt(manual.sync, nowMs),
        }
      : undefined,
  };
}
