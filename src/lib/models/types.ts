export type Seating = "seated" | "standing";

/** The five journey conditions shared by every model. */
export interface JourneyConditions {
  /** 0–10 */
  crowding: number;
  /** 0–10 */
  noise: number;
  /** Air temperature in the train, °C (10–35). */
  temperature: number;
  seating: Seating;
  /** Minutes, 30–60 */
  duration: number;
}

export type Level = "low" | "medium" | "high";
export type ThermalLevel = "cold" | "comfortable" | "hot";
export type DurationLevel = "short" | "medium" | "long";
export type DiscomfortLevel = "very_low" | "low" | "medium" | "high" | "very_high";

export interface RuleDescription {
  ruleId: string;
  crowding: Level;
  noise: Level;
  temperature: ThermalLevel;
  seating: Seating;
  duration: DurationLevel;
  discomfort: DiscomfortLevel;
}

export interface ActiveRule extends RuleDescription {
  /** Firing strength (min of the five memberships), rounded to 4 decimals. */
  activation: number;
}

export interface FuzzyResult {
  score: number;
  /** The three strongest activated rules. */
  activeRules: ActiveRule[];
  totalActiveRules: number;
}
