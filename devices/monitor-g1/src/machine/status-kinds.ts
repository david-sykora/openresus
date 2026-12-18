/**
 * A status line of the defibrillation block that carries no number (G1-SCR-034); `empty` is the line
 * of a held charge, which says nothing (G1-DEF-006, G1-DEF-011).
 */
export interface PlainDefibrillationStatus {
  readonly kind: "ready" | "disarmed" | "noQrs" | "noPads" | "empty";
}

/** The status line while the charge grows: `Charging… N %` (G1-SCR-034). */
export interface ChargingDefibrillationStatus {
  readonly kind: "charging";
  /** The charge in percent. */
  readonly percent: number;
}

/** The status line after a shock: `Shock delivered: N J` or its synchronised form (G1-SCR-034). */
export interface ShockDefibrillationStatus {
  readonly kind: "shock" | "shockSync";
  /** The delivered energy in joules. */
  readonly energyJ: number;
}

/** What the defibrillation status line says (G1-DEF-011). */
export type DefibrillationStatus =
  PlainDefibrillationStatus | ChargingDefibrillationStatus | ShockDefibrillationStatus;

/** The text of the NIBP status line (G1-SCR-033). */
export type NibpStatusKind = "idle" | "inflating" | "measuring" | "done" | "failed" | "noCuff";

/** What the NIBP button says: it starts a measurement or cancels the running one (G1-SCR-033). */
export type NibpButtonKind = "start" | "cancel";

/** The label of the NIBP value: the pressure unit, or the unit of the cuff pressure (G1-SCR-033). */
export type NibpLabelKind = "value" | "cuff";

/**
 * What the state text of the pacing block says (G1-PAC-001): pacing is off, pacing runs, or the pads
 * are missing and the device asks for them.
 */
export type PacingStatusKind = "off" | "running" | "noPads";

/** What the charge button says: `Charge` while there is no charge, `Disarm` while one is held (G1-SCR-034). */
export type ChargeButtonKind = "charge" | "disarm";
