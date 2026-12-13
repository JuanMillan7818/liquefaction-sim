import { describe, expect, it } from "vitest";
import { type Building, damageProgress, DEFAULT_BUILDING, evaluateBuilding, tiltAt } from "./building";
import { PRESETS } from "./presets";
import { simulate } from "./simulate";

const run = (presetId: string, patch: Partial<Building> = {}) => {
  const preset = PRESETS.find((p) => p.id === presetId);
  if (!preset) throw new Error(presetId);
  const result = simulate(preset.scenario);
  return { result, building: evaluateBuilding({ ...DEFAULT_BUILDING, ...patch }, result) };
};

describe("recorded PGA", () => {
  it("overrides the distance estimate", () => {
    expect(run("colombia-2026").result.pga).toBe(0.43);
    expect(run("niigata").result.pga).toBeCloseTo(0.19, 2);
  });
});

describe("evaluateBuilding", () => {
  it("overturns a slender building on liquefied soil", () => {
    const { result, building } = run("niigata");
    expect(building.outcome).toBe("vuelco");
    expect(building.startFrame).toBe(result.liquefactionFrame);
    expect(building.capacityKpa).toBeLessThan(building.loadKpa);
  });

  it("tilts without overturning when low and wide", () => {
    const { building } = run("niigata", { floors: 4, widthM: 10 });
    expect(building.outcome).toBe("inclinado");
    expect(building.tiltFinalRad).toBeGreaterThan(0);
    expect(building.tiltFinalRad).toBeLessThan(Math.PI / 6);
  });

  it("stands on piles, and on dense soil", () => {
    expect(run("niigata", { foundation: "pilotes" }).building.outcome).toBe("en pie");
    expect(run("control").building.outcome).toBe("en pie");
  });

  it("collapses a fragile structure under the 2026 recorded shaking", () => {
    const { result, building } = run("colombia-2026", { structure: "fragil", foundation: "pilotes" });
    expect(building.outcome).toBe("colapso");
    expect(building.startFrame).toBeLessThan(result.shakeFrames);
    expect(run("colombia-2026", { foundation: "pilotes" }).building.outcome).toBe("en pie");
    // Leaning on liquefied soil does not protect a fragile structure.
    expect(run("colombia-2026").building.outcome).toBe("inclinado");
    expect(run("colombia-2026", { structure: "fragil" }).building.outcome).toBe("colapso");
  });

  it("honours forced failures where the model predicts none", () => {
    expect(run("control", { fall: "vuelco" }).building).toMatchObject({ outcome: "vuelco", forced: true });
    expect(run("control", { fall: "colapso" }).building).toMatchObject({ outcome: "colapso", forced: true });
  });

  it("progresses monotonically from intact to final", () => {
    const { result, building } = run("niigata");
    expect(damageProgress(building, 0)).toBe(0);
    let previous = 0;
    for (let f = 0; f < result.frames; f++) {
      expect(tiltAt(building, f)).toBeGreaterThanOrEqual(previous);
      previous = tiltAt(building, f);
    }
    expect(previous).toBeCloseTo(Math.PI / 2, 6);
  });
});
