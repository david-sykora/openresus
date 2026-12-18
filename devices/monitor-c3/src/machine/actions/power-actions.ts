import { assertEvent } from "xstate";

import {
  SLOT_NUMBERS,
  levelOfSlot,
  remainingMinutes,
  slotsOfSimulation,
  withSlotLevel,
} from "../../power/battery-model.js";
import { batteryTextsOf } from "../../power/battery-texts.js";
import { base } from "../base-setup.js";
import { MAINS_OFF_DISPLAY_MS, MAINS_ON_DISPLAY_MS, RUN_TIME_MS } from "../constants.js";
import { freshMissionContext } from "../context.js";
import { sessionTimeOf } from "../session-time.js";
import { startTimer } from "../timers.js";

import type { StartMode } from "../../power/boot-timeline.js";
import type { MachineContext } from "../context.js";
import type { MachineAction } from "../timers.js";

/**
 * Starts a new mission (PW01 to PW03, C3-PWR-004): a pending profile becomes the active one, and
 * everything that belongs to a mission starts fresh (C3-PWR-008, MD-10).
 *
 * @param context - The context at the switch-on press.
 * @param startMode - The mode of the key that switched the device on.
 * @returns The changed fields of the context.
 */
function missionStart(context: MachineContext, startMode: StartMode): Partial<MachineContext> {
  const setup = context.pending?.profile ?? context.setup;
  return {
    ...freshMissionContext(setup),
    setup,
    setupProfileId: context.pending?.profileId ?? context.setupProfileId,
    pending: undefined,
    startMode,
    mode: "monitoring",
    missionStartAt: context.clock.now(),
  };
}

/** A switch-on action for each of the three keys (PW01, PW02, PW03). */
function beginMission(startMode: StartMode): MachineAction {
  return base.assign(({ context }) => missionStart(context, startMode));
}

/** The actions of the power region that change the context or tell the server. */
export const powerActions = {
  beginMissionMonitoring: beginMission("monitoring"),
  beginMissionAed: beginMission("aed"),
  beginMissionManual: beginMission("manual"),

  /** `send:powerChanged { on: true }` at the switch-on press, before the start-up (C3-PWR-007). */
  sendPowerOn: base.emit(({ context }) => ({
    type: "sendAction",
    action: { type: "powerChanged", on: true, at: sessionTimeOf(context.clock) },
  })),

  /** `send:powerChanged { on: false }` after the stop actions of the regions (C3-PWR-027). */
  sendPowerOff: base.emit(({ context }) => ({
    type: "sendAction",
    action: { type: "powerChanged", on: false, at: sessionTimeOf(context.clock) },
  })),

  /** The operating status LED of the start-up pattern lights or goes dark (PW04, C3-PWR-061). */
  operatingLedLit: base.assign({ operatingLedLit: true }),
  operatingLedDark: base.assign({ operatingLedLit: false }),

  /** The jog-dial light of the start-up lights for 0.6 s (PW05, PW47, C3-PWR-063). */
  jogLightOn: base.assign({ jogLightLit: true }),
  jogLightOff: base.assign({ jogLightLit: false }),

  /** PW30: a battery slot changed; the running time is recalculated at once (C3-PWR-043). */
  applyBattery: base.assign(({ context, event }) => {
    assertEvent(event, "server.setBattery");
    const slots = withSlotLevel(context.slots, event.slot, event.levelPercent);
    return { slots, remainingMinutes: remainingMinutes(slots) };
  }),

  /** PW29: mains changed; the power block follows after 4.5 s or 4.3 s (C3-PWR-057). */
  applyMains: base.assign(({ event }) => {
    assertEvent(event, "server.setMains");
    return { mains: event.on };
  }),

  startMainsDisplay: base.enqueueActions(({ enqueue, event }) => {
    assertEvent(event, "server.setMains");
    enqueue(startTimer("mainsDisplay", event.on ? MAINS_ON_DISPLAY_MS : MAINS_OFF_DISPLAY_MS));
  }),

  /** PW43: the power block switches in one frame (C3-PWR-057, OQ-572). */
  switchPowerBlock: base.assign(({ context }) => ({
    powerBlockForm: context.mains ? "mains" : "battery",
  })),

  /** PW31: the remaining running time is recalculated every 10 s (C3-PWR-043, OQ-551). */
  recalculateRunTime: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign({ remainingMinutes: remainingMinutes(context.slots) });
    enqueue(startTimer("runTime", RUN_TIME_MS));
  }),

  /**
   * PW30, PW29: the technical texts of the batteries follow the slots and mains while the device is
   * on (C3-PWR-045, C3-PWR-046, C3-PWR-059): the owner adds and removes its texts.
   */
  syncBatteryTexts: base.enqueueActions(({ context, enqueue }) => {
    const wanted = batteryTextsOf(context.slots, context.mains);
    const isActive = (key: string, instance: number): boolean =>
      context.messages.technical.some((entry) => entry.key === key && entry.instance === instance);
    for (const text of wanted) {
      if (!isActive(text.key, text.instance)) {
        enqueue.raise({ type: "msg.add", key: text.key, instance: text.instance });
      }
    }
    for (const entry of context.messages.technical) {
      const stillWanted = wanted.some(
        (text) => text.key === entry.key && text.instance === entry.instance,
      );
      if ((entry.key === "batteryLow" || entry.key === "noBatteryInserted") && !stillWanted) {
        enqueue.raise({ type: "msg.remove", key: entry.key, instance: entry.instance });
      }
    }
  }),

  /** The batteries and mains change: the count (PW24, PW27) and the supply with its texts (PW28, PW30) look again. */
  raisePowerEvaluate: base.enqueueActions(({ enqueue }) => {
    enqueue.raise({ type: "power.evaluate" });
    enqueue.raise({ type: "power.supply" });
  }),

  /**
   * PW32, PW33, C3-SET-001, C3-SET-002: the profile waits for the next switch-on, the simulation
   * fields apply at once as the instructor's conditions.
   */
  storePendingSetup: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "setup.changed");
    enqueue.assign({
      pending: { profileId: event.profileId, profile: event.profile },
      setup: {
        ...context.setup,
        simulation: {
          ...context.setup.simulation,
          nibpDurationProfile: event.profile.simulation.nibpDurationProfile,
        },
      },
    });
    const incoming = slotsOfSimulation(event.profile.simulation);
    for (const slot of SLOT_NUMBERS) {
      const levelPercent = levelOfSlot(incoming, slot);
      if (levelPercent !== levelOfSlot(context.slots, slot)) {
        enqueue.raise({ type: "server.setBattery", slot, levelPercent });
      }
    }
    if (event.profile.simulation.mains !== context.mains) {
      enqueue.raise({ type: "server.setMains", on: event.profile.simulation.mains });
    }
  }),
};
