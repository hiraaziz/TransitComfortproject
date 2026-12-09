/**
 * Numeric primitives that reproduce scikit-fuzzy 0.5.0 / NumPy behaviour exactly,
 * so the TypeScript fuzzy model returns the same scores as the original Python model.
 * Do not "simplify" these: the edge cases (exact equality checks, evaluation order)
 * are what keep the results identical.
 */

/** numpy.linspace(start, stop, num) with endpoint=true. */
export function linspace(start: number, stop: number, num: number): number[] {
  const step = (stop - start) / (num - 1);
  const values = Array.from({ length: num }, (_, i) => i * step + start);
  values[num - 1] = stop;
  return values;
}

/** skfuzzy.trimf for a single point. */
export function trimf(x: number, a: number, b: number, c: number): number {
  let y = 0;
  if (a !== b && a < x && x < b) y = (x - a) / (b - a);
  if (b !== c && b < x && x < c) y = (c - x) / (c - b);
  if (x === b) y = 1;
  return y;
}

/** skfuzzy.trapmf for a single point. */
export function trapmf(x: number, a: number, b: number, c: number, d: number): number {
  let y = 1;
  if (x <= b) y = trimf(x, a, b, b);
  if (x >= c) y = trimf(x, c, c, d);
  if (x < a) y = 0;
  if (x > d) y = 0;
  return y;
}

/** numpy.interp for a single point (xp ascending). */
export function interp(x: number, xp: number[], fp: number[]): number {
  const last = xp.length - 1;
  if (x <= xp[0]) return fp[0];
  if (x >= xp[last]) return fp[last];

  // Largest j with xp[j] <= x
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xp[mid] <= x) lo = mid;
    else hi = mid;
  }

  if (xp[lo] === x) return fp[lo];
  const slope = (fp[lo + 1] - fp[lo]) / (xp[lo + 1] - xp[lo]);
  return slope * (x - xp[lo]) + fp[lo];
}

/**
 * skfuzzy._interp_universe_fast: universe points where the membership
 * function crosses level `y` (found by linear interpolation).
 */
export function interpUniverseFast(x: number[], mf: number[], y: number): number[] {
  const above = (v: number) => (y === 0 ? v > y : v >= y);
  const points: number[] = [];
  for (let i = 0; i < x.length - 1; i++) {
    if (above(mf[i]) !== above(mf[i + 1])) {
      points.push(x[i] + ((y - mf[i]) * (x[i + 1] - x[i])) / (mf[i + 1] - mf[i]));
    }
  }
  return points;
}

/** numpy.union1d: sorted unique values. */
export function union(values: number[]): number[] {
  const sorted = [...values].sort((p, q) => p - q);
  return sorted.filter((v, i) => i === 0 || v !== sorted[i - 1]);
}

/** skfuzzy.defuzzify.centroid: exact centroid of a piecewise-linear function. */
export function centroid(x: number[], mf: number[]): number {
  let sumMomentArea = 0;
  let sumArea = 0;

  if (x.length === 1) return (x[0] * mf[0]) / Math.max(mf[0], Number.EPSILON);

  for (let i = 1; i < x.length; i++) {
    const x1 = x[i - 1];
    const x2 = x[i];
    const y1 = mf[i - 1];
    const y2 = mf[i];

    if ((y1 === y2 && y2 === 0) || x1 === x2) continue;

    let moment: number;
    let area: number;
    if (y1 === y2) {
      moment = 0.5 * (x1 + x2);
      area = (x2 - x1) * y1;
    } else if (y1 === 0 && y2 !== 0) {
      moment = (2.0 / 3.0) * (x2 - x1) + x1;
      area = 0.5 * (x2 - x1) * y2;
    } else if (y2 === 0 && y1 !== 0) {
      moment = (1.0 / 3.0) * (x2 - x1) + x1;
      area = 0.5 * (x2 - x1) * y1;
    } else {
      moment = ((2.0 / 3.0) * (x2 - x1) * (y2 + 0.5 * y1)) / (y1 + y2) + x1;
      area = 0.5 * (x2 - x1) * (y1 + y2);
    }

    sumMomentArea += moment * area;
    sumArea += area;
  }

  return sumMomentArea / Math.max(sumArea, Number.EPSILON);
}

/** Python's round(x, 4): rounds half to even on exact ties. Intended for x >= 0. */
export function round4(x: number): number {
  const [intPart, frac] = x.toFixed(30).split(".");
  if (/^\d{3}[02468]50*$/.test(frac)) {
    return Number(`${intPart}.${frac.slice(0, 4)}`);
  }
  return Number(x.toFixed(4));
}
