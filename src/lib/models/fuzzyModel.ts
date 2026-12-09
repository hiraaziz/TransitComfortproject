/**
 * Mamdani fuzzy inference system for perceived passenger discomfort.
 * Originally a port of the Python model (scikit-fuzzy control system):
 *   AND = min, rule implication = clip (min), aggregation = max,
 *   defuzzification = centroid on the upsampled output universe,
 *   then rescaled so the best possible journey scores 0 and the worst 10.
 */
import { centroid, interp, interpUniverseFast, linspace, round4, trapmf, trimf, union } from "./fuzzyMath";
import { RULES } from "./fuzzyRules";
import { TEMPERATURE_MAX, TEMPERATURE_MIN, THERMAL_TERMS } from "./thermal";
import type { ActiveRule, DiscomfortLevel, FuzzyResult, JourneyConditions } from "./types";
import { normalizeInputs, parseSeating } from "./weightedModel";

interface FuzzyVariable {
  universe: number[];
  terms: Record<string, number[]>;
}

function sample(universe: number[], mf: (x: number) => number): number[] {
  return universe.map(mf);
}

function levelVariable(): FuzzyVariable {
  const universe = linspace(0, 10, 101);
  return {
    universe,
    terms: {
      low: sample(universe, (x) => trapmf(x, 0, 0, 2.5, 5)),
      medium: sample(universe, (x) => trimf(x, 2.5, 5, 7.5)),
      high: sample(universe, (x) => trapmf(x, 5, 7.5, 10, 10)),
    },
  };
}

const durationUniverse = linspace(30, 60, 301);
const temperatureUniverse = linspace(TEMPERATURE_MIN, TEMPERATURE_MAX, 251); // 0.1 °C steps
const outputUniverse = linspace(0, 10, 101);

/** Input variables (crowding, noise, temperature, seating, duration). */
export const INPUT_VARIABLES: Record<keyof JourneyConditions, FuzzyVariable> = {
  crowding: levelVariable(),
  noise: levelVariable(),
  // Air temperature in °C: discomfort rises both when too cold and when too hot.
  temperature: {
    universe: temperatureUniverse,
    terms: {
      cold: sample(temperatureUniverse, THERMAL_TERMS.cold),
      comfortable: sample(temperatureUniverse, THERMAL_TERMS.comfortable),
      hot: sample(temperatureUniverse, THERMAL_TERMS.hot),
    },
  },
  seating: {
    universe: [0, 1],
    terms: { seated: [1, 0], standing: [0, 1] },
  },
  duration: {
    universe: durationUniverse,
    // Pilot adjustment: "medium" peaks at 40 minutes; 47.5+ minutes is fully "long".
    terms: {
      short: sample(durationUniverse, (x) => trapmf(x, 30, 30, 32.5, 40)),
      medium: sample(durationUniverse, (x) => trimf(x, 32.5, 40, 47.5)),
      long: sample(durationUniverse, (x) => trapmf(x, 40, 47.5, 60, 60)),
    },
  },
};

/** Output variable: passenger discomfort, 0–10. Term order matters (matches Python). */
export const OUTPUT_VARIABLE: { universe: number[]; terms: Record<DiscomfortLevel, number[]> } = {
  universe: outputUniverse,
  terms: {
    very_low: sample(outputUniverse, (x) => trapmf(x, 0, 0, 1, 2.5)),
    low: sample(outputUniverse, (x) => trimf(x, 0, 2.5, 5)),
    medium: sample(outputUniverse, (x) => trimf(x, 2.5, 5, 7.5)),
    high: sample(outputUniverse, (x) => trimf(x, 5, 7.5, 10)),
    very_high: sample(outputUniverse, (x) => trapmf(x, 7.5, 9, 10, 10)),
  },
};

type Memberships = Record<keyof JourneyConditions, Record<string, number>>;

function fuzzify(crisp: Record<keyof JourneyConditions, number>): Memberships {
  const result = {} as Memberships;
  for (const name of Object.keys(INPUT_VARIABLES) as (keyof JourneyConditions)[]) {
    const variable = INPUT_VARIABLES[name];
    result[name] = Object.fromEntries(
      Object.entries(variable.terms).map(([label, mf]) => [label, interp(crisp[name], variable.universe, mf)]),
    );
  }
  return result;
}

/** Clip each output term at its cut level, aggregate with max and return the centroid. */
function defuzzify(cuts: Record<DiscomfortLevel, number>): number {
  // Upsample the output universe at the points where each term crosses its cut level
  const { universe, terms } = OUTPUT_VARIABLE;
  const extraPoints = (Object.keys(terms) as DiscomfortLevel[]).flatMap((label) =>
    interpUniverseFast(universe, terms[label], cuts[label]),
  );
  const upsampled = union([...universe, ...extraPoints]);

  // Aggregate the clipped output terms (max of min)
  const aggregated = new Array<number>(upsampled.length).fill(0);
  for (const label of Object.keys(terms) as DiscomfortLevel[]) {
    upsampled.forEach((x, i) => {
      const clipped = Math.min(cuts[label], interp(x, universe, terms[label]));
      if (clipped > aggregated[i]) aggregated[i] = clipped;
    });
  }

  return centroid(upsampled, aggregated);
}

const onlyTerm = (level: DiscomfortLevel) =>
  Object.fromEntries(Object.keys(OUTPUT_VARIABLE.terms).map((t) => [t, t === level ? 1 : 0])) as Record<
    DiscomfortLevel,
    number
  >;

/**
 * A centroid can never reach the ends of the output universe: with only "very low" fully active it is
 * about 0.93, with only "very high" about 9.07. These are the lowest and highest centroids any input can
 * produce, so they are mapped linearly onto 0 and 10 to make scores comparable with 0–10 ratings.
 */
export const CENTROID_MIN = defuzzify(onlyTerm("very_low"));
export const CENTROID_MAX = defuzzify(onlyTerm("very_high"));

function rescale(raw: number): number {
  const score = ((raw - CENTROID_MIN) / (CENTROID_MAX - CENTROID_MIN)) * 10;
  return Math.min(10, Math.max(0, score));
}

/** Predict discomfort (0–10) and return the strongest activated rules. */
export function predictFuzzy(conditions: JourneyConditions): FuzzyResult {
  normalizeInputs(conditions); // same validation as the weighted model
  const seating = parseSeating(conditions.seating);

  const memberships = fuzzify({
    crowding: conditions.crowding,
    noise: conditions.noise,
    temperature: conditions.temperature,
    seating: seating === "seated" ? 0 : 1,
    duration: conditions.duration,
  });

  // Rule firing strengths (AND = min) and per-output-term cuts (OR = max)
  const cuts = Object.fromEntries(Object.keys(OUTPUT_VARIABLE.terms).map((t) => [t, 0])) as Record<
    DiscomfortLevel,
    number
  >;
  const activeRules: ActiveRule[] = [];

  for (const rule of RULES) {
    const strength = Math.min(
      memberships.crowding[rule.crowding],
      memberships.noise[rule.noise],
      memberships.temperature[rule.temperature],
      memberships.seating[rule.seating],
      memberships.duration[rule.duration],
    );
    cuts[rule.discomfort] = Math.max(cuts[rule.discomfort], strength);
    if (strength > 0) activeRules.push({ ...rule, activation: round4(strength) });
  }

  activeRules.sort((a, b) => b.activation - a.activation); // stable, like Python's sort

  return {
    score: round4(rescale(defuzzify(cuts))),
    activeRules: activeRules.slice(0, 3),
    totalActiveRules: activeRules.length,
  };
}
