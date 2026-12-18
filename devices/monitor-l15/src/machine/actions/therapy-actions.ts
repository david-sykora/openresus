import { base } from "../base-setup.js";
import { bothBelowReplace } from "../battery.js";
import { chargeTimeMs } from "../charge.js";
import { DISARM_MESSAGE_MS, GREY_TILES_MS } from "../constants.js";
import { protocolEnergy, stepEnergy } from "../energy.js";
import { withTherapy } from "../therapy-assign.js";
import { initialTherapy } from "../therapy-context.js";

import type { MachineContext } from "../context.js";
import type { MachineEvent } from "../events.js";
import type { AfterDisarm } from "../therapy-context.js";

/** The energy level step an input asks for: ENERGY SELECT up or down, or a detent of the speed dial. */
function stepOf(event: MachineEvent): -1 | 1 | undefined {
  if (event.type === "press.energyUp") {
    return 1;
  }
  if (event.type === "press.energyDown") {
    return -1;
  }
  return event.type === "dial.rotate" ? event.delta : undefined;
}

/** The selected energy after the step an event asks for (L15-MAN-003). */
function steppedSettings(context: MachineContext, event: MachineEvent): MachineContext["settings"] {
  const step = stepOf(event);
  return step === undefined
    ? context.settings
    : { ...context.settings, energyJ: stepEnergy(context.settings.energyJ, step) };
}

/** The disarm sequence leads to `afterDisarm` (TH080 to TH083). */
function disarmTo(afterDisarm: AfterDisarm): ReturnType<typeof base.assign> {
  return base.assign(({ context }) => withTherapy(context, { afterDisarm }));
}

/** Actions of the Manual therapy states (TH001, TH070 to TH096). */
export const therapyActions = {
  /** TH001, L15-MAN-002: the energy follows an active manual energy protocol by shock number; else it is the energy restored or read from the profile. */
  applyStartEnergy: base.assign(({ context }) => {
    const energyJ = protocolEnergy(context.setup.manual.energyProtocolJ, context.shockCount);
    return energyJ === undefined ? {} : { settings: { ...context.settings, energyJ } };
  }),

  /** The flashing pictures of a panel start with their on phase when its state is entered. */
  markPanelSince: base.assign(({ context }) =>
    withTherapy(context, { panelSinceMs: context.clock.now() }),
  ),

  /** TH071: the energy one level up or down, without wrap (L15-MAN-003). */
  stepEnergyByInput: base.assign(({ context, event }) => ({
    settings: steppedSettings(context, event),
  })),

  /** TH081, L15-MAN-005: ENERGY SELECT while charging or charged steps the energy and the dialog follows the disarm. */
  disarmToEnergySelect: base.assign(({ context, event }) => ({
    settings: steppedSettings(context, event),
    ...withTherapy(context, { afterDisarm: "energySelect" }),
  })),

  /** TH080, TH082: the disarm leads to the idle state. */
  disarmToIdle: disarmTo("idle"),

  /** TH083, TH086: the disarm leads to `Connect cable` without `Cannot Charge` (L15-MAN-020). */
  disarmToConnectCable: disarmTo("connectCable"),

  /** TH073: the charge starts; the charge time depends on the energy and on the batteries (L15-MAN-012, L15-MAN-013). */
  beginCharge: base.enqueueActions(({ context, enqueue }) => {
    const energyJ = context.settings.energyJ;
    enqueue.assign(
      withTherapy(context, {
        chargeStartedAtMs: context.clock.now(),
        chargeTargetJ: energyJ,
        chargeDurationMs: chargeTimeMs(energyJ, bothBelowReplace(context.wells)),
        chargedAtMs: undefined,
      }),
    );
    enqueue.emit({ type: "playTone", id: "tone-charging" });
  }),

  /** Exit of `manual.charging`: the charging tone ends at charge complete and is cut on disarm (L15-SND-001). */
  stopChargingTone: base.emit({ type: "stopTone", id: "tone-charging" }),

  /** TH078: the charge is complete; the charged tone plays unless the setup switches the shock tone off (L15-SND-010, OQ-142). */
  completeCharge: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTherapy(context, { chargedAtMs: context.clock.now() }));
    if (context.setup.manual.shockTone) {
      enqueue.emit({ type: "playTone", id: "tone-charged" });
    }
  }),

  /** Exit of `manual.charged`: shock, disarm and power off stop the charged tone. */
  stopChargedTone: base.enqueueActions(({ context, enqueue }) => {
    if (context.setup.manual.shockTone) {
      enqueue.emit({ type: "stopTone", id: "tone-charged" });
    }
  }),

  /** Entry of `manual.disarming`: the event `Charge removed` (L15-MAN-020). */
  logChargeRemoved: base.emit(({ context }) => ({
    type: "logEvent",
    text: "Charge removed",
    atMs: context.clock.now(),
  })),

  /** TH085: `Disarming...` appears in message row 2 for 2.4 s. */
  addDisarmingMessage: base.raise({
    type: "msg.add",
    key: "disarming",
    durationMs: DISARM_MESSAGE_MS,
  }),

  /** TH075, TH092: CHARGE with the cable faulty adds `Cannot Charge` for as long as the panel shows (OQ-134). */
  addCannotCharge: base.raise({ type: "msg.add", key: "cannotCharge" }),

  /** Exit of `manual.connectCable`: `Cannot Charge` goes with the panel. */
  removeCannotCharge: base.raise({ type: "msg.remove", key: "cannotCharge" }),

  /** TH089, entry of `manual.energyDelivered`: the battery tiles are grey and the energy tile empty for 1.0 s (L15-MAN-027). */
  startGreyTiles: base.assign(({ context }) =>
    withTherapy(context, { greyUntilMs: context.clock.now() + GREY_TILES_MS }),
  ),

  /** TOP09, TOP11, TOP12: the device goes off and every charge is removed (L15-PWR-006). */
  clearTherapy: base.assign(() => ({ therapy: initialTherapy() })),
};
