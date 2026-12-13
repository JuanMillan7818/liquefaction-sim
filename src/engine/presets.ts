import type { Scenario } from "./simulate";

export interface Preset {
  id: string;
  name: string;
  note: string;
  scenario: Scenario;
}

/**
 * Scenarios inspired by well-known events. Values are representative
 * approximations for teaching, not reconstructions of the sites.
 */
export const PRESETS: Preset[] = [
  {
    id: "niigata",
    name: "Inspirado en Niigata 1964",
    note: "Arena suelta y freático somero: edificios volcados por pérdida de capacidad portante.",
    scenario: {
      magnitude: 7.5,
      distanceKm: 30,
      waterTableM: 1,
      capThicknessM: 0.5,
      sandThicknessM: 10,
      n160: 8,
      finesPct: 5,
      soilType: "arena",
      saturationPct: 100,
      pgaG: null,
    },
  },
  {
    id: "christchurch",
    name: "Inspirado en Christchurch 2011",
    note: "Sismo moderado muy cercano sobre limos arenosos: volcanes de arena en barrios enteros.",
    scenario: {
      magnitude: 6.2,
      distanceKm: 8,
      waterTableM: 1.5,
      capThicknessM: 1,
      sandThicknessM: 8,
      n160: 10,
      finesPct: 15,
      soilType: "arena",
      saturationPct: 100,
      pgaG: null,
    },
  },
  {
    id: "kobe",
    name: "Inspirado en Kobe 1995",
    note: "Rellenos portuarios sueltos: asentamientos generalizados en islas artificiales.",
    scenario: {
      magnitude: 6.9,
      distanceKm: 15,
      waterTableM: 2.5,
      capThicknessM: 0,
      sandThicknessM: 13,
      n160: 9,
      finesPct: 10,
      soilType: "arena",
      saturationPct: 100,
      pgaG: null,
    },
  },
  {
    // Mw 7.4 at ~108 km depth (USGS). PGA recorded by SGC at Jamundi, ~202 km from
    // the epicentre. The shallow-crust PGA relation does not apply at this depth.
    // The soil profile is assumed: no site data was available.
    id: "colombia-2026",
    name: "Inspirado en Colombia 2026",
    note: "10 de agosto, Mw 7.4, San José del Palmar (Chocó), a unos 108 km de profundidad. Usa los 0.43 g registrados en Jamundí, a 202 km. El suelo es supuesto: la licuefacción se reportó como posible, sin confirmar.",
    scenario: {
      magnitude: 7.4,
      distanceKm: 202,
      waterTableM: 2,
      capThicknessM: 1,
      sandThicknessM: 8,
      n160: 10,
      finesPct: 15,
      soilType: "arena",
      saturationPct: 100,
      pgaG: 0.43,
    },
  },
  {
    id: "control",
    name: "Control: arena densa",
    note: "Mismo sismo fuerte sobre suelo denso: la presión de poros no sube.",
    scenario: {
      magnitude: 7.5,
      distanceKm: 30,
      waterTableM: 1,
      capThicknessM: 0.5,
      sandThicknessM: 10,
      n160: 32,
      finesPct: 5,
      soilType: "arena",
      saturationPct: 100,
      pgaG: null,
    },
  },
];
