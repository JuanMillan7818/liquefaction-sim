import { describe, expect, it } from "vitest";
import {
  cleanSandN,
  cyclesFromPoreRatio,
  cyclicResistanceRatio,
  magnitudeScalingFactor,
  peakGroundAcceleration,
  poreRatioFromCycles,
  severityFromLpi,
  stressReduction,
  volumetricStrain,
} from "./liquefaction";
import { PRESETS } from "./presets";
import { maxRuAt, type Scenario, simulate } from "./simulate";

const base: Scenario = {
  magnitude: 7.5,
  distanceKm: 20,
  waterTableM: 1.5,
  capThicknessM: 1,
  sandThicknessM: 8,
  n160: 8,
  finesPct: 5,
  soilType: "arena",
  saturationPct: 100,
  pgaG: null,
};

describe("empirical relations", () => {
  it("matches hand-computed CRR values", () => {
    expect(cyclicResistanceRatio(10)).toBeCloseTo(0.1131, 3);
    expect(cyclicResistanceRatio(20)).toBeCloseTo(0.2154, 3);
    expect(cyclicResistanceRatio(30)).toBe(Infinity);
  });

  it("gives MSF = 1 at the reference magnitude", () => {
    expect(magnitudeScalingFactor(7.5)).toBeCloseTo(1, 2);
    expect(magnitudeScalingFactor(6)).toBeGreaterThan(1);
  });

  it("reduces stress with depth continuously", () => {
    expect(stressReduction(0)).toBe(1);
    expect(stressReduction(9.15)).toBeCloseTo(stressReduction(9.16), 2);
  });

  it("applies fines correction only above 5%", () => {
    expect(cleanSandN(10, 5)).toBe(10);
    expect(cleanSandN(10, 35)).toBe(17);
    expect(cleanSandN(10, 20)).toBeGreaterThan(10);
  });

  it("estimates PGA near hand-computed Joyner-Boore value", () => {
    expect(peakGroundAcceleration(7.5, 20)).toBeCloseTo(0.292, 2);
  });

  it("inverts pore pressure generation", () => {
    const ru = poreRatioFromCycles(4, 10);
    expect(cyclesFromPoreRatio(ru, 10)).toBeCloseTo(4, 6);
    expect(poreRatioFromCycles(10, 10)).toBeCloseTo(1, 6);
    expect(poreRatioFromCycles(1, Infinity)).toBe(0);
  });

  it("produces Ishihara-range volumetric strain at low FS", () => {
    const strain = volumetricStrain(0.5, 10);
    expect(strain).toBeGreaterThan(0.03);
    expect(strain).toBeLessThan(0.045);
    expect(volumetricStrain(2.5, 10)).toBe(0);
  });

  it("classifies LPI per Iwasaki", () => {
    expect(severityFromLpi(0)).toBe("nula");
    expect(severityFromLpi(4)).toBe("baja");
    expect(severityFromLpi(10)).toBe("alta");
    expect(severityFromLpi(20)).toBe("muy alta");
  });
});

describe("simulate", () => {
  const peakRu = (s: Scenario) => {
    const r = simulate(s);
    let peak = 0;
    for (let f = 0; f < r.frames; f++) peak = Math.max(peak, maxRuAt(r, f));
    return peak;
  };

  it("liquefies loose sand under a strong earthquake", () => {
    const r = simulate(base);
    expect(r.minFs).toBeLessThan(1);
    expect(r.liquefactionFrame).toBeGreaterThanOrEqual(0);
    expect(r.liquefactionFrame).toBeLessThan(r.shakeFrames);
    expect(r.settlementFinalM).toBeGreaterThan(0.05);
  });

  it("does not generate pressure in non-liquefiable dense sand", () => {
    const r = simulate({ ...base, n160: 32 });
    expect(r.minFs).toBe(Infinity);
    expect(peakRu({ ...base, n160: 32 })).toBe(0);
    expect(r.lpi).toBe(0);
    expect(r.settlementFinalM).toBe(0);
  });

  it("produces more pressure with stronger shaking", () => {
    const far = { ...base, distanceKm: 150, magnitude: 6 };
    expect(peakRu(far)).toBeLessThan(peakRu(base));
  });

  it("keeps the soil above the water table free of excess pressure", () => {
    const r = simulate(base);
    const last = (r.frames - 1) * r.cells;
    for (let i = 0; i < r.cells; i++) {
      if (r.depth[i] < base.waterTableM) expect(r.ru[last + i]).toBe(0);
    }
  });

  it("stays bounded and dissipates after shaking", () => {
    const r = simulate(base);
    for (const value of r.ru) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    expect(maxRuAt(r, r.frames - 1)).toBeLessThan(0.1);
  });

  it("traps pressure below a clay cap when the water table is above it", () => {
    const open = simulate({ ...base, capThicknessM: 0, waterTableM: 1 });
    const capped = simulate({ ...base, capThicknessM: 3, waterTableM: 1 });
    expect(maxRuAt(capped, capped.frames - 1)).toBeGreaterThan(maxRuAt(open, open.frames - 1));
  });

  it("settles monotonically up to the final estimate", () => {
    const r = simulate(base);
    let previous = 0;
    for (let f = 0; f < r.frames; f++) {
      const surface = r.settlement[f * r.cells];
      expect(surface).toBeGreaterThanOrEqual(previous);
      previous = surface;
    }
    expect(previous).toBeLessThanOrEqual(r.settlementFinalM + 1e-4);
    expect(previous).toBeGreaterThan(0.8 * r.settlementFinalM);
  });

  it("gains resistance as saturation drops", () => {
    const full = simulate(base);
    const partial = simulate({ ...base, saturationPct: 80 });
    expect(partial.minFs).toBeGreaterThan(full.minFs);
    expect(partial.lpi).toBeLessThan(full.lpi);
    expect(partial.settlementFinalM).toBeLessThan(full.settlementFinalM);
    expect(full.saturationFactor).toBe(1);
  });

  it("does not liquefy below the minimum saturation", () => {
    const dry = simulate({ ...base, saturationPct: 45 });
    expect(dry.minFs).toBe(Infinity);
    expect(dry.lpi).toBe(0);
    expect(peakRu({ ...base, saturationPct: 45 })).toBe(0);
  });

  it("never liquefies clay, even under extreme shaking", () => {
    const extreme = { ...base, soilType: "arcilla" as const, magnitude: 8.5, distanceKm: 1 };
    const r = simulate(extreme);
    expect(r.minFs).toBe(Infinity);
    expect(r.lpi).toBe(0);
    expect(r.settlementFinalM).toBe(0);
    expect(peakRu(extreme)).toBe(0);
  });

  it("makes silt more resistant than clean sand but slower to drain", () => {
    const sand = simulate(base);
    const silt = simulate({ ...base, soilType: "limo" });
    expect(silt.minFs).toBeGreaterThan(sand.minFs);
    expect(silt.liquefactionFrame).toBeGreaterThanOrEqual(0);
    const ruAtHour = (r: typeof sand) => {
      const frame = r.time.findIndex((t) => t >= 3600);
      return frame < 0 ? 0 : maxRuAt(r, frame);
    };
    expect(ruAtHour(silt)).toBeGreaterThan(ruAtHour(sand));
  });

  it("ignores the fines control for silt", () => {
    const low = simulate({ ...base, soilType: "limo", finesPct: 0 });
    const high = simulate({ ...base, soilType: "limo", finesPct: 50 });
    expect(low.minFs).toBe(high.minFs);
  });

  it("is deterministic", () => {
    expect(simulate(base).ru).toEqual(simulate(base).ru);
  });

  it("separates liquefiable presets from the dense control", () => {
    const results = Object.fromEntries(PRESETS.map((p) => [p.id, simulate(p.scenario)]));
    expect(results.niigata.lpi).toBeGreaterThan(5);
    expect(results.christchurch.lpi).toBeGreaterThan(5);
    expect(results.kobe.lpi).toBeGreaterThan(5);
    expect(results.control.lpi).toBe(0);
  });
});
