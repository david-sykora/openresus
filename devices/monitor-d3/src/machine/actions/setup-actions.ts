import { assertEvent } from "xstate";

import { nibpSettingsAfterCategory } from "../../nibp/nibp-settings.js";
import { batteryOfSetting } from "../../power/battery.js";
import { base } from "../base-setup.js";
import { storeChange } from "./monitoring-actions.js";

/** The actions of the conditions, the setup profile and the trainee settings (03, "Battery and mains", "Setup profile"). */
export const setupActions = {
  /** PW22, D3-PWR-040: the battery slot changed; an instructor's condition wins over the profile from then on. */
  applyBattery: base.assign(({ context, event }) => {
    assertEvent(event, "server.setBattery");
    return {
      battery: event.level,
      batteryConditionSet: context.batteryConditionSet || event.source === "instructor",
    };
  }),

  /** PW22, D3-PWR-040: mains changed. */
  applyMains: base.assign(({ context, event }) => {
    assertEvent(event, "server.setMains");
    return {
      mains: event.on,
      mainsConditionSet: context.mainsConditionSet || event.source === "instructor",
    };
  }),

  /** D3-SET-042: the pads cable was plugged in or out; the ECG channel looks at the Pads source again (EC05, EC06). */
  applyTherapyCable: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "server.setTherapyCable");
    storeChange(enqueue, context, {
      therapyCable: event.connected,
      therapyCableConditionSet: context.therapyCableConditionSet || event.source === "instructor",
    });
  }),

  /**
   * PW23, D3-SET-001, D3-SET-002: the profile waits for the next switch-on; the `simulation` fields
   * apply at once, each unless the instructor set the matching condition.
   */
  storePendingSetup: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "setup.changed");
    const { simulation } = event.profile;
    enqueue.assign({
      pending: { profileId: event.profileId, profile: event.profile },
      // D3-SET-002, D3-SET-460: the contact impedance applies at once.
      padImpedanceOhm: event.profile.simulation.padImpedanceOhm,
    });
    if (!context.batteryConditionSet) {
      enqueue.raise({
        type: "server.setBattery",
        level: batteryOfSetting(simulation.battery1),
        source: "profile",
      });
    }
    if (!context.mainsConditionSet) {
      enqueue.raise({ type: "server.setMains", on: simulation.mains, source: "profile" });
    }
    if (!context.therapyCableConditionSet) {
      enqueue.raise({
        type: "server.setTherapyCable",
        connected: simulation.therapyCable,
        source: "profile",
      });
    }
  }),

  /** D3-PWR-081, D3-PWR-082, D3-NBP-031: a confirmed category goes through the one event that replaces the trainee settings; `Initial Pressure` returns to the factory value of the category. */
  applyCategory: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "category.set");
    enqueue.raise({
      type: "trainee.settingsChanged",
      settings: {
        ...context.traineeSettings,
        category: event.category,
        nibp: nibpSettingsAfterCategory(context.traineeSettings.nibp, event.category),
      },
    });
  }),

  /** D3-PWR-062: the flashing of `ledService` starts at this moment (OQ-2402). */
  startServiceFlash: base.assign(({ context }) => ({ serviceFlashFrom: context.clock.now() })),

  /** D3-PWR-062: the flashing ends. */
  stopServiceFlash: base.assign({ serviceFlashFrom: undefined }),
};
