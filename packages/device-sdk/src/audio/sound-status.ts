/**
 * Whether a sound of a device is heard (FD-01, FD-02): `verified` is a sound whose form is settled
 * and, for a voice prompt, whose file is listed in `docs/assets.md`; `placeholder` is a generated
 * stand-in and `unsure` a sound whose form is an open question or whose file is missing. Only
 * `verified` sounds are played; the others are silent for their catalogued length (see
 * `docs/sounds.md`).
 */
export type SoundStatus = "verified" | "placeholder" | "unsure";

/**
 * Whether a sound with this status reaches the audio service (FD-02).
 *
 * @param status - The status of the sound in the manifest.
 * @returns `true` for `verified`, `false` for every other status.
 */
export function isAudible(status: SoundStatus): boolean {
  return status === "verified";
}
