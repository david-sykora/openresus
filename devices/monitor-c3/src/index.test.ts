import { describe, expect, it } from "vitest";

import { monitorC3EcgLeads } from "./ecg-lead-table.js";
import { deviceFrontUrl, layout, monitorC3 } from "./index.js";
import { deviceLayout } from "./layout.generated.js";
import { monitorC3SetupLabels } from "./setup-choice-labels.js";
import { monitorC3SetupFields } from "./setup-fields.js";

describe("MonitorC3 package entry", () => {
  it("exports the definition with the factory profile", () => {
    expect(monitorC3.manifest.id).toBe("monitor-c3");
    expect(monitorC3.setupProfiles["factory"]).toBeDefined();
  });

  it("exports the generated layout as layout for the registry", () => {
    expect(layout).toBe(deviceLayout);
    expect(Object.keys(layout.elements)).toContain("monitor_area");
  });

  it("C3-CTL-058 exports a manifest stage that is the stage of the generated layout, 1521.35 x 1080 at the origin", () => {
    expect(layout.stage).toEqual({ x: 0, y: 0, width: 1521.35, height: 1080 });
    expect(monitorC3.manifest.stage).toEqual({
      width: layout.stage.width,
      height: layout.stage.height,
    });
  });

  it("exports the front image URL as an svg asset", () => {
    expect(deviceFrontUrl).toMatch(/\.svg$/u);
  });

  it("carries the setup descriptors, labels and ECG leads in the definition", () => {
    expect(monitorC3.setupFields).toHaveLength(monitorC3SetupFields.length);
    expect(monitorC3.setupLabels).toBe(monitorC3SetupLabels);
    expect(monitorC3.ecgLeads).toBe(monitorC3EcgLeads);
  });
});
