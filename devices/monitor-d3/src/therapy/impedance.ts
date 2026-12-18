/** The contact impedance above which a shock is refused, in ohm (D3-MAN-045, D3-MAN-052). */
export const IMPEDANCE_REFUSAL_OHM = 300;

/** The impedance from which the second circle shows, in ohm (D3-MAN-052). */
export const IMPEDANCE_FAIR_FROM_OHM = 150;

/** What the contact impedance indicator knows (D3-MAN-051 to D3-MAN-053). */
export interface ImpedanceFacts {
  /** The pads cable is plugged in (`therapyCable`). */
  readonly therapyCable: boolean;
  /** The pads are on the patient (`attachments.pads`). */
  readonly padsOn: boolean;
  /** `simulation.padImpedanceOhm`, 25 to 400. */
  readonly ohm: number;
}

/** The colour of a circle or the value: a palette token name of the screen. */
export type ImpedanceColour = "green" | "amber" | "red" | "white";

/** Which circle is lit: the first, the second or the third; the others are white. */
export type ImpedanceCircle = 0 | 1 | 2;

/** What the indicator shows. */
export interface ImpedanceReading {
  /** The lit circle, or `undefined` when all three are white (cable unplugged). */
  readonly circle: ImpedanceCircle | undefined;
  readonly colour: ImpedanceColour;
  /** The value in ohm, or `undefined` for `---`. */
  readonly ohm: number | undefined;
}

/**
 * The reading of the indicator (D3-MAN-051 to D3-MAN-053): below 150 ohm the first circle and the
 * value in green, 150 to 300 ohm the second in amber, above 300 ohm the third in red with `---`;
 * the pads off with the cable plugged in the same red; the cable unplugged all white with `---`.
 *
 * @param facts - The cable, the pads and the setup value.
 * @returns The reading.
 */
export function impedanceReadingOf(facts: ImpedanceFacts): ImpedanceReading {
  if (!facts.therapyCable) {
    return { circle: undefined, colour: "white", ohm: undefined };
  }
  if (!facts.padsOn || facts.ohm > IMPEDANCE_REFUSAL_OHM) {
    return { circle: 2, colour: "red", ohm: undefined };
  }
  return facts.ohm < IMPEDANCE_FAIR_FROM_OHM
    ? { circle: 0, colour: "green", ohm: facts.ohm }
    : { circle: 1, colour: "amber", ohm: facts.ohm };
}

/**
 * Whether the impedance refuses a shock: the pads off the patient or above 300 ohm (D3-MAN-045,
 * D3-MAN-055); it does not depend on whether the indicator is shown.
 *
 * @param facts - The pads and the setup value.
 * @returns `true` when no shock is delivered.
 */
export function isShockRefused(facts: Pick<ImpedanceFacts, "padsOn" | "ohm">): boolean {
  return !facts.padsOn || facts.ohm > IMPEDANCE_REFUSAL_OHM;
}
