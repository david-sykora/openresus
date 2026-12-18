import { machineSetup } from "../machine-setup.js";

/**
 * The `transmission` region (TX01 to TX11, L15-REP-020 to L15-REP-024): `idle`, `attempting` (2 s),
 * `connecting` (3 s) and `transmitting` (5 s). The `Transmit` menu is a menu of the `ui` region (TX01,
 * TX11); `Send` and `Cancel...` reach this region as `tx.send` and `tx.cancel`, the automatic
 * transmission of a 12-lead as `tx.start`. The status messages are added at the entry of a state and
 * removed at its exit. It sends the 12-lead and the Event Summary; the failure of a transmission
 * (TX08) and the printed transmission report stay in the backlog (L15-REP-022).
 */
export const transmissionRegion = machineSetup.createStateConfig({
  initial: "idle",
  on: {
    /** TX11: the choices of the menu are used by the next `Send`. */
    "ui.transmitReport": { actions: "chooseReport" },
    "ui.transmitSite": { actions: "chooseSite" },
  },
  states: {
    idle: {
      entry: "clearActive",
      on: {
        "tx.send": [
          /** TX02, L15-REP-023: `No Sites Defined` for 3 s. */
          { guard: "noSitesDefined", actions: "showNoSites" },
          /** L15-REP-021, OQ-379: a 12-lead needs an acquired 12-lead. */
          { guard: "nothingToSend" },
          /** TX03. */
          { target: "attempting", actions: "beginSend" },
        ],
        /** TX03: the automatic transmission of the 12-lead (L15-SET-080). */
        "tx.start": { target: "attempting", actions: "beginStart" },
      },
    },
    attempting: {
      entry: machineSetup.raise({ type: "msg.add", key: "attemptingToTransmit" }),
      exit: machineSetup.raise({ type: "msg.remove", key: "attemptingToTransmit" }),
      /** TX05 */
      after: { txAttempt: "connecting" },
      on: { "tx.cancel": { target: "idle", actions: "cancelTransmission" } },
    },
    connecting: {
      entry: "showConnecting",
      exit: machineSetup.raise({ type: "msg.remove", key: "connectingTo" }),
      /** TX06 */
      after: { txConnect: "transmitting" },
      on: { "tx.cancel": { target: "idle", actions: "cancelTransmission" } },
    },
    transmitting: {
      entry: "showTransmitting",
      exit: "clearTransmitting",
      /** TX07 */
      after: { txSend: { target: "idle", actions: "completeTransmission" } },
      on: {
        /** TX10 */
        "timer.tx.percent": { actions: "tickPercent" },
        /** TX09 */
        "tx.cancel": { target: "idle", actions: "cancelTransmission" },
      },
    },
  },
});
