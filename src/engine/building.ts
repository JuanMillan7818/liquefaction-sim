import type { SimulationResult } from "./simulate";

export type Foundation = "superficial" | "pilotes";
export type Structure = "sismorresistente" | "fragil";
export type FallMode = "auto" | "vuelco" | "colapso";
export type Outcome = "en pie" | "inclinado" | "vuelco" | "colapso";

export interface Building {
  floors: number;
  widthM: number;
  foundation: Foundation;
  structure: Structure;
  /** "auto" lets the model decide; the others force that failure. */
  fall: FallMode;
}

export const DEFAULT_BUILDING: Building = {
  floors: 6,
  widthM: 8,
  foundation: "superficial",
  structure: "sismorresistente",
  fall: "auto",
};

export const FLOOR_HEIGHT_M = 2.5;
const FLOOR_LOAD_KPA = 12;
/** Teaching value for the shear strength of the non-liquefied crust. */
const CRUST_STRENGTH_KPA = 25;
/** Slenderness over bearing safety above which tilting turns into overturning. */
const OVERTURN_INDEX = 3;
const MAX_STANDING_TILT_RAD = (25 * Math.PI) / 180;
/** Teaching values for the spectral acceleration each structure survives, g. */
const STRUCTURE_CAPACITY_G: Record<Structure, number> = { sismorresistente: 1.6, fragil: 0.6 };

const OVERTURN_FRAMES = 80;
const COLLAPSE_FRAMES = 35;

export interface BuildingResult {
  building: Building;
  outcome: Outcome;
  forced: boolean;
  tiltFinalRad: number;
  /** Frames between which the damage develops; -1 if there is none. */
  startFrame: number;
  endFrame: number;
  loadKpa: number;
  /** Bearing capacity once the soil liquefies; Infinity if it does not matter. */
  capacityKpa: number;
  demandG: number;
  strengthG: number;
}

/**
 * Undrained bearing capacity over liquefied soil: residual strength from Olson &
 * Stark (2002) plus punching through the crust above it.
 */
function liquefiedBearingCapacity(building: Building, result: SimulationResult): number {
  if (result.liquefactionFrame < 0) return Infinity;
  const first = result.fs.findIndex((value) => value < 1);
  if (first < 0) return Infinity;
  const crustM = result.depth[first] - result.dz / 2;
  if (crustM > 2 * building.widthM) return Infinity;
  const below = Math.min(result.cells - 1, first + Math.round(building.widthM / 2 / result.dz));
  const strengthRatio = 0.03 + 0.0075 * Math.min(12, result.scenario.n160);
  return 5.14 * strengthRatio * result.sigmaEff[below] + (2 * crustM * CRUST_STRENGTH_KPA) / building.widthM;
}

/** Plateau of a design-type spectrum, decaying with the period of taller buildings. */
function spectralAmplification(floors: number): number {
  return 2.5 * Math.min(1, 0.6 / (0.1 * floors));
}

export function evaluateBuilding(building: Building, result: SimulationResult): BuildingResult {
  const amplification = spectralAmplification(building.floors);
  const strengthG = STRUCTURE_CAPACITY_G[building.structure];
  const loadKpa = building.floors * FLOOR_LOAD_KPA;
  const capacityKpa =
    building.foundation === "pilotes" ? Infinity : liquefiedBearingCapacity(building, result);
  const bearingFs = capacityKpa / loadKpa;
  const index = (building.floors * FLOOR_HEIGHT_M) / building.widthM / bearingFs;

  const finish = (outcome: Outcome, start: number, tiltFinalRad: number): BuildingResult => {
    const duration = outcome === "colapso" ? COLLAPSE_FRAMES : OVERTURN_FRAMES;
    return {
      building,
      outcome,
      forced: building.fall !== "auto",
      tiltFinalRad,
      startFrame: start,
      endFrame: start < 0 ? -1 : Math.min(result.frames - 1, start + duration),
      loadKpa,
      capacityKpa,
      demandG: amplification * result.pga,
      strengthG,
    };
  };

  const peakFrame = result.accelG.reduce(
    (best, value, i) => (Math.abs(value) > Math.abs(result.accelG[best]) ? i : best),
    0,
  );
  if (building.fall === "colapso") return finish("colapso", peakFrame, 0);
  if (building.fall === "vuelco") {
    const start = result.liquefactionFrame >= 0 ? result.liquefactionFrame : peakFrame;
    return finish("vuelco", start, Math.PI / 2);
  }

  const collapseFrame = result.accelG.findIndex((value) => amplification * Math.abs(value) >= strengthG);
  const sinks = bearingFs < 1;
  const overturns = sinks && index >= OVERTURN_INDEX;
  // A building already toppling no longer shakes itself apart; one that only leans still can.
  if (collapseFrame >= 0 && (!overturns || collapseFrame <= result.liquefactionFrame)) {
    return finish("colapso", collapseFrame, 0);
  }
  if (overturns) return finish("vuelco", result.liquefactionFrame, Math.PI / 2);
  if (sinks) {
    return finish("inclinado", result.liquefactionFrame, (MAX_STANDING_TILT_RAD * index) / OVERTURN_INDEX);
  }
  return finish("en pie", -1, 0);
}

/** Damage progress at a fractional frame, 0-1. Depends only on the frame, so it can be scrubbed. */
export function damageProgress(result: BuildingResult, playhead: number): number {
  if (result.startFrame < 0) return 0;
  const span = Math.max(1, result.endFrame - result.startFrame);
  return Math.min(1, Math.max(0, (playhead - result.startFrame) / span));
}

/** Tilt in radians at a fractional frame. */
export function tiltAt(result: BuildingResult, playhead: number): number {
  const p = damageProgress(result, playhead);
  // Toppling accelerates; sinking into soft soil settles gently.
  const eased = result.outcome === "vuelco" ? p ** 2.4 : p * p * (3 - 2 * p);
  return result.tiltFinalRad * eased;
}

export function buildingExplanation(result: BuildingResult): string {
  const { outcome, forced, building } = result;
  if (forced && outcome === "vuelco") return "Vuelco forzado: ilustra cómo gira un edificio rígido sin apoyo firme.";
  if (forced) return "Colapso forzado: ilustra cómo caen los pisos uno sobre otro.";
  if (outcome === "vuelco") return "El suelo licuado no soporta el peso y el edificio, esbelto, vuelca casi entero.";
  if (outcome === "inclinado") return "El suelo licuado cede bajo el edificio, que se hunde de un lado pero no llega a volcar.";
  if (outcome === "colapso") return "La sacudida supera la resistencia de la estructura y los pisos caen uno sobre otro.";
  if (building.foundation === "pilotes") return "Los pilotes llevan la carga a la capa firme y la estructura resiste la sacudida.";
  return "El suelo conserva capacidad para el peso y la estructura resiste la sacudida.";
}
