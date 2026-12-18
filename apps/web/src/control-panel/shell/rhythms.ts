import { RhythmListResponseSchema } from "@openresus/protocol";
import type { RhythmSummary } from "@openresus/protocol";

import type { HttpGet } from "../../services/app-services.js";

/**
 * Loads the rhythm catalogue. A failure leaves the chip without a name; the
 * snapshot still shows SpO2. The body is never logged.
 */
export async function loadRhythms(httpGet: HttpGet): Promise<readonly RhythmSummary[]> {
  try {
    const response = await httpGet("/api/rhythms");
    if (response.status !== 200) {
      return [];
    }
    const body: unknown = await response.json();
    const parsed = RhythmListResponseSchema.safeParse(body);
    return parsed.success ? parsed.data.rhythms : [];
  } catch {
    // The catalogue is optional for the shell. The chip omits the name.
    return [];
  }
}
