/** Parameter colour tone of a vital tile. */
export type VitalTone = "hr" | "spo2" | "co2" | "neutral";

/** Source key that maps to a {@link VitalTone}. */
export type VitalToneSource = "hr" | "spo2" | "rr" | "temperatureC" | "etco2" | "nibp";

/** Maps a vital source to the monitor-aligned tone. */
export function toneOf(source: VitalToneSource): VitalTone {
  switch (source) {
    case "hr":
      return "hr";
    case "spo2":
      return "spo2";
    case "etco2":
      return "co2";
    case "rr":
    case "temperatureC":
    case "nibp":
      return "neutral";
    default: {
      const unexpected: never = source;
      return unexpected;
    }
  }
}
