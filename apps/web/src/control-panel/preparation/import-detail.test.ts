import { describe, expect, it } from "vitest";

import { importedDetailOf } from "./import-detail.js";
import { importedDefinition } from "./import.test-support.js";
import { ratesOfDefinition } from "./preview-phases-model.js";

describe("SI-63 the detail of an imported scenario", () => {
  const definition = importedDefinition("import-0a1b2c3d");

  it("SI-63 has the shape of GET /api/scenarios/:id with every text in the language asked", () => {
    const en = importedDetailOf(definition, "en");
    const cs = importedDetailOf(definition, "cs");
    expect(en?.id).toBe("import-0a1b2c3d");
    expect(en?.title).toBe("ALS adult");
    expect(cs?.title).toBe("ALS dospělý");
    expect(en?.phases).toHaveLength(definition.phases.length);
    expect(en?.phases[0]?.rhythmId).toBe(definition.phases[0]?.patient.rhythmId);
  });

  it("SI-63 carries no rates: they come from the definition", () => {
    const rates = ratesOfDefinition(definition);
    expect(rates.size).toBeGreaterThan(0);
    expect(JSON.stringify(importedDetailOf(definition, "en"))).not.toContain("rateBpm");
  });
});
