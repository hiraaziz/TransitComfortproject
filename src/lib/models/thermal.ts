/**
 * Temperature input: the air temperature in the train in degrees Celsius.
 * Discomfort is non-monotonic: it rises both below and above the comfort band,
 * which a single "more is worse" scale cannot express.
 */
import { trapmf } from "./fuzzyMath";
import type { ThermalLevel } from "./types";

/** Accepted input range in °C (whole degrees from the UI). */
export const TEMPERATURE_MIN = 10;
export const TEMPERATURE_MAX = 35;

/**
 * Membership functions for the three temperature terms.
 * Comfortable is fully 20–23 °C (typical heated/air-conditioned train cabin);
 * discomfort builds faster on the hot side (fully hot from 27 °C, fully cold below 14 °C).
 */
export const THERMAL_TERMS: Record<ThermalLevel, (celsius: number) => number> = {
  cold: (x) => trapmf(x, TEMPERATURE_MIN, TEMPERATURE_MIN, 14, 19),
  comfortable: (x) => trapmf(x, 16, 20, 23, 26),
  hot: (x) => trapmf(x, 23, 27, TEMPERATURE_MAX, TEMPERATURE_MAX),
};

/** Thermal discomfort on a 0–10 scale: 0 inside the comfort band, 10 when fully cold or fully hot. */
export function thermalDiscomfort(celsius: number): number {
  return 10 * Math.max(THERMAL_TERMS.cold(celsius), THERMAL_TERMS.hot(celsius));
}
