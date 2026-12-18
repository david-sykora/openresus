import { machineSetup } from "../machine-setup.js";

/**
 * The region `ecg` (EC01 to EC25, MO01 to MO14 as far as they reach the channel): the auto lead,
 * the lead-off states and texts, the HR, the heart symbol, the QRS markers and the QRS/pulse tone
 * volume, the lead, gain, sweep and filter rows of the ECG curve menu. The state of the channel is
 * the part `ecg` of the monitoring context and its steps are pure functions (`monitoring/`); this
 * region maps the events to them.
 */
export const ecgRegion = machineSetup.createStateConfig({
  initial: "active",
  states: {
    active: {
      on: {
        "patient.updated": { actions: "ecgChanged" },
        "patient.padsOn": { actions: "ecgChanged" },
        "patient.padsOff": { actions: "ecgChanged" },
        "patient.leadOn": { actions: "ecgChanged" },
        "patient.leadOff": { actions: "ecgChanged" },
        "patient.ecgCableOn": { actions: "ecgChanged" },
        "patient.ecgCableOff": { actions: "ecgChanged" },
        "mode.enterMonitoring": { actions: "ecgChanged" },
        "mode.enterAed": { actions: "ecgChanged" },
        "mode.enterManual": { actions: "ecgChanged" },
        "mode.enterPacer": { actions: "ecgChanged" },
        "pacer.start": { actions: "ecgChanged" },
        "pacer.stop": { actions: "ecgChanged" },
        "patient.qrs": { actions: "ecgQrs" },
        "timer.leadOff": { actions: "ecgLeadOffTimer" },
        "timer.hrFirst": { actions: "ecgHrFirst" },
        "timer.hrNoBeat": { actions: "ecgHrNoBeat" },
        "timer.heartFlash": { actions: "ecgHeartOff" },
        "menu.select": { guard: "ecgRowSelected", actions: "ecgSelect" },
        "menu.action": { guard: "ecgFilterPressed", actions: "ecgFilterToggle" },
        "softkeyMenu.apply": { actions: "qrsApply" },
      },
    },
  },
});

/** The region `spo2` (SP01 to SP13): the oximeter, its texts, SpO2, PR and the pleth. */
export const spo2Region = machineSetup.createStateConfig({
  initial: "active",
  states: {
    active: {
      on: {
        "patient.spo2ProbeOn": { actions: "spo2ProbeOn" },
        "patient.spo2ProbeOff": { actions: "spo2ProbeOff" },
        "patient.updated": { actions: "spo2Updated" },
        "patient.pulseBeat": { actions: "spo2Pulse" },
        "timer.spo2Ready": { actions: "spo2Ready" },
        "timer.spo2Second": { actions: "spo2Second" },
        "menu.select": { guard: "plethRowSelected", actions: "plethSelect" },
      },
    },
  },
});

/** The region `co2` (CO01 to CO08): the CO2 sensor, its texts, EtCO2, the unit, the scale and the capnogram. */
export const co2Region = machineSetup.createStateConfig({
  initial: "active",
  states: {
    active: {
      on: {
        "patient.co2LineOn": { actions: "co2LineOn" },
        "patient.co2LineOff": { actions: "co2LineOff" },
        "patient.breathEnd": { actions: "co2Update" },
        "timer.co2Ready": { actions: "co2Ready" },
        "timer.co2Update": { actions: "co2Update" },
        "menu.select": { guard: "co2RowSelected", actions: "co2Select" },
      },
    },
  },
});
