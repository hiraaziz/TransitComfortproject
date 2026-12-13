import type { DiscomfortLevel, DurationLevel, Level, RuleDescription, Seating, ThermalLevel } from "./types";

export const LEVELS: Level[] = ["low", "medium", "high"];
export const THERMAL_LEVELS: ThermalLevel[] = ["cold", "comfortable", "hot"];
export const SEATINGS: Seating[] = ["seated", "standing"];
export const DURATION_LEVELS: DurationLevel[] = ["short", "medium", "long"];

const SEVERITY: Record<Level, number> = { low: 0, medium: 1, high: 2 };
// High noise weighs more than one step above medium (pilot adjustment 2026-12-13: an otherwise
// comfortable seated 30-minute journey with high noise is medium, not low).
const NOISE_SEVERITY: Record<Level, number> = { low: 0, medium: 1, high: 3.5 };
// Too cold and too hot are both uncomfortable; the comfort band adds nothing. Pilot adjustment
// 2026-12-13: raised from 2 so that heat or cold alone makes an otherwise fine journey high.
const THERMAL_SEVERITY: Record<ThermalLevel, number> = { cold: 6, comfortable: 0, hot: 6 };
const SEATING_SEVERITY: Record<Seating, number> = { seated: 0, standing: 1 };
const DURATION_SEVERITY: Record<DurationLevel, number> = { short: 0, medium: 1, long: 2 };

/**
 * Output linguistic category for one rule.
 * The severity parameters are literature-informed heuristic design
 * assumptions, not learned coefficients.
 */
export function determineConsequent(
  crowding: Level,
  noise: Level,
  temperature: ThermalLevel,
  seating: Seating,
  duration: DurationLevel,
): DiscomfortLevel {
  const c = SEVERITY[crowding];
  const n = SEVERITY[noise];
  const t = THERMAL_SEVERITY[temperature];
  const s = SEATING_SEVERITY[seating];
  const d = DURATION_SEVERITY[duration];
  const badTemperature = temperature !== "comfortable";

  // Base discomfort severity
  let severity = 1.5 * c + NOISE_SEVERITY[noise] + t + 2.0 * s;

  // Interaction: crowding and standing, growing with duration (pilot adjustment:
  // a short crowded standing journey is medium and becomes high as it gets longer)
  if (c === 2 && s === 1) severity += 0.5 + 0.5 * d;

  // Interaction: crowding and noise overlap (a crowded train is noisy partly because of the crowd), so
  // together they count less than their sum. Pilot adjustment 2026-12-13: keeps a seated, crowded, noisy
  // 30-minute journey medium now that high noise weighs more.
  if (c === 2 && n === 2) severity -= 1.0;

  // Interaction: heat and crowding (body heat, stuffy air). Cold is not made worse by crowding.
  if (temperature === "hot" && c === 2) severity += 1.0;

  // Interaction: loud noise and duration (pilot adjustment 2026-12-13: sustained loud noise becomes
  // tiring, so an otherwise comfortable seated journey with high noise reaches ~6 at 45 minutes)
  if (n === 2) severity += 1.5 * d;

  // Interaction: standing and duration (pilot adjustment 2026-12-13: raised from 0.5 so that standing
  // in otherwise normal conditions grows from medium at 30 minutes to high at 50+ minutes)
  if (s === 1) severity += 1.25 * d;

  // Interaction: standing makes high noise or an uncomfortable temperature (too cold or too hot) worse
  if (s === 1 && (n === 2 || badTemperature)) severity += 0.75;
  // Interaction: heat and standing (fully hot + standing is very high even when everything else is fine)
  if (s === 1 && temperature === "hot") severity += 1.0;

  // Prolonged exposure to uncomfortable conditions
  if (d === 2) {
    if (c === 2) severity += 0.5;
    if (badTemperature) severity += 0.5;
    if (n === 2) severity += 0.5;
  }

  if (severity < 1.5) return "very_low";
  if (severity < 3.5) return "low";
  if (severity < 6.0) return "medium";
  if (severity < 9.0) return "high";
  return "very_high";
}

/** All 162 input combinations as Mamdani IF-THEN rules (R001–R162). */
export function generateRules(): RuleDescription[] {
  const rules: RuleDescription[] = [];
  for (const crowding of LEVELS)
    for (const noise of LEVELS)
      for (const temperature of THERMAL_LEVELS)
        for (const seating of SEATINGS)
          for (const duration of DURATION_LEVELS) {
            rules.push({
              ruleId: `R${String(rules.length + 1).padStart(3, "0")}`,
              crowding,
              noise,
              temperature,
              seating,
              duration,
              discomfort: determineConsequent(crowding, noise, temperature, seating, duration),
            });
          }
  return rules;
}

export const RULES: readonly RuleDescription[] = generateRules();
