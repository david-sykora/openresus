import { describe, expect, it } from "vitest";

import { SOUND_STATUS, isToneAudible, statusOfSound } from "./sound-status.js";
import { TONE_IDS } from "./tone-table.js";

const MANIFEST = import.meta.glob<string>("../../../../docs/sounds.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** One row of a table of the manifest. */
interface ManifestRow {
  readonly id: string;
  readonly kind: string;
  readonly status: string;
}

/** The text of one `## <heading>` section of `docs/sounds.md` up to the next `## ` heading. */
function sectionOf(heading: string): string {
  const text = Object.values(MANIFEST).join("");
  const start = text.indexOf(`\n## ${heading}\n`);
  expect(start, `section ${heading}`).toBeGreaterThanOrEqual(0);
  const next = text.indexOf("\n## ", start + 1);
  return text.slice(start, next < 0 ? undefined : next);
}

/** The rows of the tables under the sub-heading `### <sub>` of a section; the status is in cell `statusCell`. */
function rowsUnder(section: string, sub: string, statusCell: number): readonly ManifestRow[] {
  const start = section.indexOf(`### ${sub}`);
  expect(start, `sub-section ${sub}`).toBeGreaterThanOrEqual(0);
  const next = section.indexOf("\n### ", start + 1);
  const body = section.slice(start, next < 0 ? undefined : next);
  return body.split("\n").flatMap((line) => {
    const cells = line.split("|").map((cell) => cell.trim());
    const id = /^`([a-z0-9-]+)`$/u.exec(cells[1] ?? "")?.[1];
    const status = /^`([a-z]+)`$/u.exec(cells.at(statusCell) ?? "")?.[1];
    return id === undefined || status === undefined ? [] : [{ id, kind: cells[2] ?? "", status }];
  });
}

describe("Manifest of MonitorB8", () => {
  it("B8-SND-024 lists every tone of the code in docs/sounds.md with the status of the typed table", () => {
    const rows = rowsUnder(sectionOf("MonitorB8"), "Sounds in the code", 5);
    expect(rows).toHaveLength(Object.keys(SOUND_STATUS).length);
    expect(Object.fromEntries(rows.map((row) => [row.id, row.status]))).toEqual(SOUND_STATUS);
    expect(rows.map((row) => row.id)).toEqual([...TONE_IDS]);
    for (const row of rows) {
      expect(row.kind, row.id).toBe("tone");
    }
  });

  it("B8-SND-024 lists in Recordings to deliver exactly the tones that are not verified", () => {
    const delivered = rowsUnder(sectionOf("Recordings to deliver"), "MonitorB8", 2).map(
      (row) => row.id,
    );
    const muted = TONE_IDS.filter((id) => statusOfSound(id) !== "verified");
    expect([...delivered].sort()).toEqual([...muted].sort());
    expect(muted).toHaveLength(6);
  });

  it("B8-SND-002 holds the statuses of the tone table of 12: the four settled tones verified, the six working defaults unsure", () => {
    const verified = TONE_IDS.filter((id) => statusOfSound(id) === "verified");
    expect(verified).toEqual([
      "tone-alarm-high",
      "tone-alarm-medium",
      "tone-alarm-low",
      "tone-nibp-done",
    ]);
    for (const id of [
      "tone-alarm-reminder",
      "tone-beat",
      "tone-pulse",
      "tone-startup",
      "tone-power-fail",
      "tone-touch",
    ] as const) {
      expect(statusOfSound(id), id).toBe("unsure");
    }
  });

  it("B8-SND-002 only a verified tone is audible", () => {
    expect(isToneAudible("tone-alarm-high")).toBe(true);
    expect(isToneAudible("tone-touch")).toBe(false);
    expect(isToneAudible("tone-touch", () => "verified")).toBe(true);
    expect(isToneAudible("tone-alarm-high", () => "placeholder")).toBe(false);
  });

  it("B8-SND-024 the introduction of the manifest names the typed table of MonitorB8", () => {
    expect(Object.values(MANIFEST).join("")).toContain(
      "devices/monitor-b8/src/sound/sound-status.ts",
    );
  });
});
