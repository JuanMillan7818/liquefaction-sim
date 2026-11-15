/**
 * Empirical liquefaction relations. Pure functions with SI units (kPa, m) and
 * acceleration in g. References are noted on each function.
 */

/** Non-liquefiable threshold for the Youd et al. (2001) CRR curve. */
export const N_NON_LIQUEFIABLE = 30;

/** Exponent of the CSR-N curve for clean sand (Idriss, 1999). */
const CYCLE_EXPONENT = 0.34;

/** Pore pressure generation shape factor (Booker et al., 1976). */
const BOOKER_THETA = 0.7;

/** Below this saturation the pore air absorbs the pressure and soil does not liquefy. */
export const MIN_LIQUEFIABLE_SATURATION = 0.5;

/**
 * CRR gain from pore air. Teaching approximation: a linear fit to the trend in
 * Yoshimi et al. (1989) and Okamura & Soga (2006), roughly x1.6 at 90% and x3 at 70%.
 */
export function saturationResistanceFactor(saturation: number): number {
  if (saturation < MIN_LIQUEFIABLE_SATURATION) return Infinity;
  return 1 + 6.5 * (1 - saturation);
}

/** Stress reduction with depth (Liao & Whitman, 1986; Youd et al., 2001). */
export function stressReduction(z: number): number {
  if (z <= 9.15) return 1 - 0.00765 * z;
  if (z <= 23) return 1.174 - 0.0267 * z;
  if (z <= 30) return 0.744 - 0.008 * z;
  return 0.5;
}

/** Cyclic stress ratio (Seed & Idriss, 1971). */
export function cyclicStressRatio(
  pgaG: number,
  sigmaV: number,
  sigmaEff: number,
  z: number,
): number {
  return 0.65 * pgaG * (sigmaV / sigmaEff) * stressReduction(z);
}

/** Clean-sand equivalent blow count (Youd et al., 2001). */
export function cleanSandN(n160: number, finesPct: number): number {
  let alpha: number;
  let beta: number;
  if (finesPct <= 5) {
    alpha = 0;
    beta = 1;
  } else if (finesPct >= 35) {
    alpha = 5;
    beta = 1.2;
  } else {
    alpha = Math.exp(1.76 - 190 / finesPct ** 2);
    beta = 0.99 + finesPct ** 1.5 / 1000;
  }
  return alpha + beta * n160;
}

/** Cyclic resistance ratio at Mw 7.5 (Youd et al., 2001). Infinite if too dense. */
export function cyclicResistanceRatio(nCs: number): number {
  if (nCs >= N_NON_LIQUEFIABLE) return Infinity;
  return 1 / (34 - nCs) + nCs / 135 + 50 / (10 * nCs + 45) ** 2 - 1 / 200;
}

/** Magnitude scaling factor (Idriss, in Youd et al., 2001). */
export function magnitudeScalingFactor(magnitude: number): number {
  return 10 ** 2.24 / magnitude ** 2.56;
}

/** Equivalent uniform cycles for a magnitude (Seed et al., 1975). */
export function equivalentCycles(magnitude: number): number {
  const table: [number, number][] = [
    [5.25, 2.5],
    [6, 5.5],
    [6.75, 10],
    [7.5, 15],
    [8.5, 26],
  ];
  if (magnitude <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [m1, n1] = table[i];
    if (magnitude <= m1) {
      const [m0, n0] = table[i - 1];
      return n0 + ((n1 - n0) * (magnitude - m0)) / (m1 - m0);
    }
  }
  return table[table.length - 1][1];
}

/**
 * Cycles to reach ru = 1, derived so that FS = 1 liquefies exactly at Neq
 * through the CSR-N power law.
 */
export function cyclesToLiquefaction(fs: number, neq: number): number {
  return fs === Infinity ? Infinity : neq * fs ** (1 / CYCLE_EXPONENT);
}

/** Excess pore pressure ratio after N of NL cycles (Seed & Booker, 1977). */
export function poreRatioFromCycles(n: number, nl: number): number {
  if (nl === Infinity || n <= 0) return 0;
  const r = Math.min(1, n / nl);
  return (2 / Math.PI) * Math.asin(r ** (1 / (2 * BOOKER_THETA)));
}

/** Inverse of poreRatioFromCycles: cycles equivalent to the current ru. */
export function cyclesFromPoreRatio(ru: number, nl: number): number {
  if (nl === Infinity || ru <= 0) return 0;
  return nl * Math.sin((Math.PI / 2) * Math.min(1, ru)) ** (2 * BOOKER_THETA);
}

/** Relative density from blow count (Idriss & Boulanger, 2008). */
export function relativeDensity(nCs: number): number {
  return Math.min(1, Math.sqrt(Math.max(0, nCs) / 46));
}

/** Maximum shear strain (Yoshimine et al., 2006; Idriss & Boulanger, 2008). */
export function maxShearStrain(fs: number, nCs: number): number {
  if (fs >= 2) return 0;
  const dr = relativeDensity(nCs);
  const limit = Math.max(0, 1.859 * (1.1 - Math.sqrt(dr)) ** 3);
  const fAlpha = 0.032 + 0.69 * Math.sqrt(Math.max(0, nCs)) - 0.13 * nCs;
  if (fs <= fAlpha) return limit;
  return Math.min(limit, 0.035 * (2 - fs) * ((1 - fAlpha) / (fs - fAlpha)));
}

/** Post-liquefaction volumetric strain (Yoshimine et al., 2006). */
export function volumetricStrain(fs: number, nCs: number): number {
  const dr = relativeDensity(nCs);
  return 1.5 * Math.exp(-2.5 * dr) * Math.min(0.08, maxShearStrain(fs, nCs));
}

/** Rock-site peak ground acceleration in g (Joyner & Boore, 1981). */
export function peakGroundAcceleration(magnitude: number, distanceKm: number): number {
  const r = Math.hypot(distanceKm, 7.3);
  return 10 ** (-1.02 + 0.249 * magnitude - Math.log10(r) - 0.00255 * r);
}

export type Severity = "nula" | "baja" | "alta" | "muy alta";

/** Liquefaction severity category for an LPI value (Iwasaki et al., 1982). */
export function severityFromLpi(lpi: number): Severity {
  if (lpi <= 0) return "nula";
  if (lpi <= 5) return "baja";
  if (lpi <= 15) return "alta";
  return "muy alta";
}
