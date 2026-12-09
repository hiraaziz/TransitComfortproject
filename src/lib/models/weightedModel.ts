import { round4 } from "./fuzzyMath";
import { TEMPERATURE_MAX, TEMPERATURE_MIN, thermalDiscomfort } from "./thermal";
import type { JourneyConditions, Seating } from "./types";

type Factor = "crowding" | "noise" | "temperature" | "seating" | "duration";
export type Weights = Record<Factor, number>;

const FACTORS: Factor[] = ["crowding", "noise", "temperature", "seating", "duration"];

/** Default literature-informed weights. */
export const DEFAULT_WEIGHTS: Weights = {
  crowding: 0.3,
  noise: 0.2,
  temperature: 0.15,
  seating: 0.25,
  duration: 0.1,
};

/** Alternative weights for sensitivity analysis. */
export const EQUAL_WEIGHTS: Weights = {
  crowding: 0.2,
  noise: 0.2,
  temperature: 0.2,
  seating: 0.2,
  duration: 0.2,
};

/** Normalize a free-form seating value ("Seated ", "STANDING") or throw. */
export function parseSeating(value: unknown): Seating {
  const seating = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (seating !== "seated" && seating !== "standing") {
    throw new RangeError("Seating must be 'seated' or 'standing'.");
  }
  return seating;
}

/**
 * Validate journey conditions and normalize them to a 0–10 scale.
 * Throws RangeError for invalid input.
 */
export function normalizeInputs(conditions: JourneyConditions): Weights {
  const { crowding, noise, temperature, duration } = conditions;

  for (const [name, value] of Object.entries({ crowding, noise })) {
    if (!(Number.isFinite(value) && value >= 0 && value <= 10)) {
      throw new RangeError(`${name} must be between 0 and 10.`);
    }
  }

  if (!(Number.isFinite(temperature) && temperature >= TEMPERATURE_MIN && temperature <= TEMPERATURE_MAX)) {
    throw new RangeError(`Temperature must be between ${TEMPERATURE_MIN} and ${TEMPERATURE_MAX} °C.`);
  }

  if (!(Number.isFinite(duration) && duration >= 30 && duration <= 60)) {
    throw new RangeError("Journey duration must be between 30 and 60 minutes.");
  }

  const seating = parseSeating(conditions.seating);

  return {
    crowding,
    noise,
    // °C → 0–10 thermal discomfort, using the same cold/hot curves as the fuzzy model
    temperature: thermalDiscomfort(temperature),
    seating: seating === "seated" ? 0 : 10,
    duration: ((duration - 30) / 30) * 10,
  };
}

/** Per-factor contribution (normalized value × weight), in factor order. */
export function weightedContributions(conditions: JourneyConditions, weights: Weights = DEFAULT_WEIGHTS) {
  const normalized = normalizeInputs(conditions);
  return FACTORS.map((factor) => ({
    factor,
    weight: weights[factor],
    contribution: normalized[factor] * weights[factor],
  }));
}

/** Predict passenger discomfort (0–10) using weighted additive scoring. */
export function predictWeighted(conditions: JourneyConditions, weights: Weights = DEFAULT_WEIGHTS): number {
  const values = Object.values(weights);
  if (Object.keys(weights).length !== FACTORS.length || FACTORS.some((f) => !(f in weights))) {
    throw new RangeError("Weights must match the five input variables.");
  }
  if (values.some((w) => w < 0)) throw new RangeError("Weights must be non-negative.");
  if (Math.abs(values.reduce((a, b) => a + b, 0) - 1) > 1e-6) {
    throw new RangeError("Weights must sum to 1.");
  }

  const score = weightedContributions(conditions, weights).reduce((sum, c) => sum + c.contribution, 0);
  return round4(score);
}
