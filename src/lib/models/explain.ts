import type { DiscomfortLevel, FuzzyResult } from "./types";

const LABELS = ["Very low", "Low", "Medium", "High", "Very high"] as const;

/** Nearest output-category centre for a 0–10 score; ties go to the higher category. */
export function discomfortLabel(score: number): (typeof LABELS)[number] {
  return LABELS[Math.min(4, Math.trunc(score / 2.5 + 0.5))];
}

export function formatLevel(level: DiscomfortLevel | string): string {
  return level.replace("_", " ");
}

/** Plain-language explanation of a fuzzy prediction for participants. */
export function explainPrediction(result: FuzzyResult): string {
  const rule = result.activeRules[0];
  if (!rule) return "The estimate combines the five conditions reported at the start.";
  return (
    `One of the strongest matching patterns combines ${rule.crowding} crowding, ` +
    `${rule.noise} noise, a ${rule.temperature} temperature, ` +
    `a ${rule.seating} passenger and a ${rule.duration} journey. ` +
    `This pattern suggests ${formatLevel(rule.discomfort)} discomfort. ` +
    "The final estimate combines all matching patterns."
  );
}
