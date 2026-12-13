import {
  cleanSandN,
  cyclesFromPoreRatio,
  cyclesToLiquefaction,
  cyclicResistanceRatio,
  cyclicStressRatio,
  equivalentCycles,
  magnitudeScalingFactor,
  peakGroundAcceleration,
  poreRatioFromCycles,
  saturationResistanceFactor,
  severityFromLpi,
  type Severity,
  volumetricStrain,
} from "./liquefaction";

export const COLUMN_DEPTH_M = 20;
const DZ = 0.25;
const GAMMA_WATER = 9.81;
const SHAKE_DT = 0.1;
const POST_FRAMES = 90;
const MAX_POST_TIME_S = 12 * 3600;
/** Pore volume fraction used to reduce unit weight when soil is partly saturated. */
const POROSITY = 0.4;
/** Pressure ratio under which the column is treated as fully dissipated. */
const DISSIPATED_RU = 0.02;

export type LayerKind = "cap" | "sand" | "base";
export type SoilType = "arena" | "limo" | "arcilla";

export interface Scenario {
  magnitude: number;
  distanceKm: number;
  waterTableM: number;
  capThicknessM: number;
  sandThicknessM: number;
  n160: number;
  finesPct: number;
  soilType: SoilType;
  /** Degree of saturation below the water table, %. */
  saturationPct: number;
  /** Recorded or user-set peak acceleration, g. Null estimates it from magnitude and distance. */
  pgaG: number | null;
}

interface LayerProps {
  gammaSat: number;
  /** Coefficient of consolidation, m2/s. */
  cv: number;
  liquefiable: boolean;
}

const LAYER_PROPS: Record<Exclude<LayerKind, "sand">, LayerProps> = {
  cap: { gammaSat: 18, cv: 1e-5, liquefiable: false },
  base: { gammaSat: 20, cv: 0.02, liquefiable: false },
};

/**
 * Main layer by soil type. Non-plastic silt liquefies but drains slowly; plastic
 * clay fails the susceptibility criteria (Boulanger & Idriss, 2006).
 */
const SOIL_PROPS: Record<SoilType, LayerProps> = {
  arena: { gammaSat: 19, cv: 0.01, liquefiable: true },
  limo: { gammaSat: 18.5, cv: 1e-3, liquefiable: true },
  arcilla: { gammaSat: 18, cv: 1e-5, liquefiable: false },
};

/** Silt is treated as fully fines-corrected; only sand exposes the fines control. */
const SILT_FINES_PCT = 60;

export interface SimulationResult {
  scenario: Scenario;
  cells: number;
  dz: number;
  depth: Float32Array;
  layer: LayerKind[];
  sigmaV: Float32Array;
  sigmaEff: Float32Array;
  csr: Float32Array;
  crr: Float32Array;
  /** Factor of safety per cell; Infinity where the soil cannot liquefy. */
  fs: Float32Array;
  nCs: Float32Array;
  frames: number;
  shakeFrames: number;
  time: Float32Array;
  accelG: Float32Array;
  /** Excess pore pressure ratio, indexed [frame * cells + cell]. */
  ru: Float32Array;
  /** Settlement accumulated from each cell downward, same indexing, m. */
  settlement: Float32Array;
  /** Illustrative sand boil intensity per frame, 0-1. */
  boil: Float32Array;
  pga: number;
  msf: number;
  neq: number;
  saturationFactor: number;
  lpi: number;
  severity: Severity;
  settlementFinalM: number;
  minFs: number;
  criticalCell: number;
  /** First frame at which any cell reaches ru >= 0.95, or -1. */
  liquefactionFrame: number;
}

function layerAt(z: number, s: Scenario): LayerKind {
  if (z < s.capThicknessM) return "cap";
  if (z < s.capThicknessM + s.sandThicknessM) return "sand";
  return "base";
}

/** Deterministic synthetic accelerogram normalised to the given peak. */
function synthesizeAccel(pga: number, steps: number, totalS: number, seed: number): Float32Array {
  let state = seed;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const tones = Array.from({ length: 9 }, () => ({
    freq: 0.6 + random() * 3.4,
    phase: random() * Math.PI * 2,
    amp: 0.4 + random() * 0.6,
  }));
  const peakTime = 0.35 * totalS;
  const accel = new Float32Array(steps);
  let peak = 0;
  for (let i = 0; i < steps; i++) {
    const t = i * SHAKE_DT;
    const ratio = t / peakTime;
    const envelope = ratio ** 2 * Math.exp(2 * (1 - ratio));
    const signal = tones.reduce(
      (sum, { freq, phase, amp }) => sum + amp * Math.sin(2 * Math.PI * freq * t + phase),
      0,
    );
    accel[i] = envelope * signal;
    peak = Math.max(peak, Math.abs(accel[i]));
  }
  for (let i = 0; i < steps; i++) accel[i] *= pga / peak;
  return accel;
}

export function simulate(scenario: Scenario): SimulationResult {
  const cells = Math.round(COLUMN_DEPTH_M / DZ);
  const depth = new Float32Array(cells);
  const layer: LayerKind[] = [];
  const sigmaV = new Float32Array(cells);
  const sigmaEff = new Float32Array(cells);
  const csr = new Float32Array(cells);
  const crr = new Float32Array(cells);
  const fs = new Float32Array(cells);
  const nCs = new Float32Array(cells);
  const cv = new Float32Array(cells);
  const saturated = new Uint8Array(cells);

  const pga = scenario.pgaG ?? peakGroundAcceleration(scenario.magnitude, scenario.distanceKm);
  const msf = magnitudeScalingFactor(scenario.magnitude);
  const neq = equivalentCycles(scenario.magnitude);
  const saturation = scenario.saturationPct / 100;
  const saturationFactor = saturationResistanceFactor(saturation);
  const finesPct = scenario.soilType === "limo" ? SILT_FINES_PCT : scenario.finesPct;
  const nl = new Float64Array(cells);
  const strainFinal = new Float32Array(cells);

  let overburden = 0;
  let lpi = 0;
  let minFs = Infinity;
  let criticalCell = 0;
  let settlementFinalM = 0;

  for (let i = 0; i < cells; i++) {
    const z = (i + 0.5) * DZ;
    const kind = layerAt(z, scenario);
    const props = kind === "sand" ? SOIL_PROPS[scenario.soilType] : LAYER_PROPS[kind];
    const isSaturated = z >= scenario.waterTableM;
    const airWeightLoss = kind === "sand" ? (1 - saturation) * POROSITY * GAMMA_WATER : 0;
    const gamma = isSaturated ? props.gammaSat - airWeightLoss : props.gammaSat - 2;
    const stress = overburden + (gamma * DZ) / 2;
    overburden += gamma * DZ;
    const porePressure = isSaturated ? GAMMA_WATER * (z - scenario.waterTableM) : 0;

    depth[i] = z;
    layer.push(kind);
    sigmaV[i] = stress;
    sigmaEff[i] = stress - porePressure;
    cv[i] = props.cv;
    saturated[i] = isSaturated ? 1 : 0;
    csr[i] = cyclicStressRatio(pga, sigmaV[i], sigmaEff[i], z);

    const liquefiable = props.liquefiable && isSaturated;
    nCs[i] = liquefiable ? cleanSandN(scenario.n160, finesPct) : Infinity;
    crr[i] = liquefiable ? cyclicResistanceRatio(nCs[i]) * saturationFactor : Infinity;
    fs[i] = crr[i] === Infinity ? Infinity : (crr[i] * msf) / csr[i];
    nl[i] = cyclesToLiquefaction(fs[i], neq);

    if (fs[i] < minFs) {
      minFs = fs[i];
      criticalCell = i;
    }
    if (fs[i] < 1 && z <= COLUMN_DEPTH_M) lpi += (1 - fs[i]) * (10 - 0.5 * z) * DZ;
    if (fs[i] !== Infinity) {
      strainFinal[i] = volumetricStrain(fs[i], nCs[i]);
      settlementFinalM += strainFinal[i] * DZ;
    }
  }

  const totalShakeS = Math.max(8, neq * 1.6);
  const shakeSteps = Math.ceil(totalShakeS / SHAKE_DT);
  const accelShake = synthesizeAccel(pga, shakeSteps, totalShakeS, 48271);

  const arias = new Float64Array(shakeSteps + 1);
  for (let i = 0; i < shakeSteps; i++) arias[i + 1] = arias[i] + accelShake[i] ** 2;
  const ariasTotal = arias[shakeSteps];

  const maxFrames = shakeSteps + POST_FRAMES;
  const time = new Float32Array(maxFrames);
  const accelG = new Float32Array(maxFrames);
  const ruFrames = new Float32Array(maxFrames * cells);
  const settleFrames = new Float32Array(maxFrames * cells);
  const boilFrames = new Float32Array(maxFrames);

  const excess = new Float64Array(cells);
  const next = new Float64Array(cells);
  const ruPeak = new Float32Array(cells);
  const maxCv = cv.reduce((max, value) => Math.max(max, value), 0);
  // Half-cell distance to the drainage boundary tightens the explicit limit.
  const stableDt = (0.2 * DZ * DZ) / maxCv;
  const severityFactor = Math.min(1, lpi / 15);

  const diffuse = (duration: number) => {
    const substeps = Math.max(1, Math.ceil(duration / stableDt));
    const dt = duration / substeps;
    for (let step = 0; step < substeps; step++) {
      for (let i = 0; i < cells; i++) {
        if (!saturated[i]) {
          next[i] = 0;
          continue;
        }
        const up =
          i === 0 || !saturated[i - 1]
            ? (2 * cv[i] * -excess[i]) / DZ
            : (((2 * cv[i] * cv[i - 1]) / (cv[i] + cv[i - 1])) * (excess[i - 1] - excess[i])) / DZ;
        const down =
          i === cells - 1
            ? 0
            : (((2 * cv[i] * cv[i + 1]) / (cv[i] + cv[i + 1])) * (excess[i + 1] - excess[i])) / DZ;
        next[i] = excess[i] + (dt * (up + down)) / DZ;
      }
      excess.set(next);
    }
    for (let i = 0; i < cells; i++) {
      excess[i] = Math.min(Math.max(0, excess[i]), sigmaEff[i]);
    }
  };

  let liquefactionFrame = -1;
  const record = (frame: number, t: number, accel: number) => {
    time[frame] = t;
    accelG[frame] = accel;
    let shallowRu = 0;
    let cumulative = 0;
    for (let i = cells - 1; i >= 0; i--) {
      const ru = sigmaEff[i] > 0 ? excess[i] / sigmaEff[i] : 0;
      ruFrames[frame * cells + i] = ru;
      ruPeak[i] = Math.max(ruPeak[i], ru);
      if (depth[i] < 10 && fs[i] < 1) shallowRu = Math.max(shallowRu, ru);
      if (ru >= 0.95 && liquefactionFrame < 0) liquefactionFrame = frame;
      const dissipated = ruPeak[i] > 0 ? 1 - ru / ruPeak[i] : 0;
      cumulative += strainFinal[i] * DZ * dissipated;
      const previous = frame > 0 ? settleFrames[(frame - 1) * cells + i] : 0;
      settleFrames[frame * cells + i] = Math.max(previous, cumulative);
    }
    boilFrames[frame] = severityFactor * shallowRu ** 2;
  };

  for (let frame = 0; frame < shakeSteps; frame++) {
    record(frame, frame * SHAKE_DT, accelShake[frame]);
    const cycles = (neq * (arias[frame + 1] - arias[frame])) / ariasTotal;
    for (let i = 0; i < cells; i++) {
      if (nl[i] === Infinity || sigmaEff[i] <= 0) continue;
      const ru = excess[i] / sigmaEff[i];
      const accumulated = cyclesFromPoreRatio(ru, nl[i]) + cycles;
      excess[i] = poreRatioFromCycles(accumulated, nl[i]) * sigmaEff[i];
    }
    diffuse(SHAKE_DT);
  }

  // Log-spaced frames: dissipation spans seconds to hours.
  let frames = shakeSteps;
  let current = totalShakeS;
  for (let k = 1; k <= POST_FRAMES; k++) {
    const target = totalShakeS * (MAX_POST_TIME_S / totalShakeS) ** (k / POST_FRAMES);
    diffuse(target - current);
    current = target;
    record(frames, target, 0);
    frames++;
    const maxRu = excess.reduce(
      (max, value, i) => Math.max(max, sigmaEff[i] > 0 ? value / sigmaEff[i] : 0),
      0,
    );
    if (maxRu < DISSIPATED_RU) break;
  }

  return {
    scenario,
    cells,
    dz: DZ,
    depth,
    layer,
    sigmaV,
    sigmaEff,
    csr,
    crr,
    fs,
    nCs,
    frames,
    shakeFrames: shakeSteps,
    time: time.slice(0, frames),
    accelG: accelG.slice(0, frames),
    ru: ruFrames.slice(0, frames * cells),
    settlement: settleFrames.slice(0, frames * cells),
    boil: boilFrames.slice(0, frames),
    pga,
    msf,
    neq,
    saturationFactor,
    lpi,
    severity: severityFromLpi(lpi),
    settlementFinalM,
    minFs,
    criticalCell,
    liquefactionFrame,
  };
}

/** Plain-language reason a scenario did not liquefy, or null if it did. */
export function noLiquefactionReason(result: SimulationResult): string | null {
  if (result.liquefactionFrame >= 0) return null;
  if (result.scenario.soilType === "arcilla") {
    return "La arcilla plástica no se licúa: la cohesión entre sus partículas mantiene la resistencia.";
  }
  if (result.saturationFactor === Infinity) {
    return "Con tan poca agua, el aire de los poros se comprime y absorbe la presión: no hay licuefacción.";
  }
  if (result.minFs === Infinity) {
    return "Suelo muy denso o sobre el nivel freático: esta capa no puede licuarse.";
  }
  return "El sismo no generó presión suficiente: el suelo resistió sin licuarse.";
}

/** Maximum ru over the column at a frame. */
export function maxRuAt(result: SimulationResult, frame: number): number {
  let max = 0;
  const start = frame * result.cells;
  for (let i = 0; i < result.cells; i++) max = Math.max(max, result.ru[start + i]);
  return max;
}
