/** Model-accuracy analysis of completed journeys (pure; used by the researcher results view). */

export const MODELS = [
  { key: "fuzzy", label: "Fuzzy logic" },
  { key: "weighted", label: "Weighted" },
  { key: "equalWeighted", label: "Equal weights" },
] as const;

export type ModelKey = (typeof MODELS)[number]["key"];

/** One completed journey as sent to the researcher view. Never includes the journey id (a bearer token). */
export interface ResultRow {
  createdAt: string;
  completedAt: string;
  participantId: string;
  crowding: number;
  noise: number;
  /** Air temperature in °C; null for legacy journeys. */
  temperatureC: number | null;
  /** Legacy 0–10 thermal-discomfort rating (before temperature was asked in °C); null otherwise. */
  thermalRating: number | null;
  seating: "seated" | "standing";
  duration: number;
  conditionsChanged: boolean;
  actual: number;
  predictions: Record<ModelKey, number>;
}

export interface ModelStats {
  key: ModelKey;
  label: string;
  /** Mean absolute error vs. the participants' actual ratings. */
  mae: number;
  /** Root mean squared error. */
  rmse: number;
  /** Mean signed error (prediction − actual): positive = overestimates discomfort. */
  bias: number;
  /** Journeys where this model was strictly closest to the actual rating. */
  closestCount: number;
}

export interface StudyStats {
  journeys: number;
  participants: number;
  models: ModelStats[];
  /** Models with the lowest MAE (more than one when tied). */
  best: ModelKey[];
  /** Journeys where two or more models tied for closest. */
  tiedCount: number;
}

export function absError(row: ResultRow, model: ModelKey): number {
  return Math.abs(row.predictions[model] - row.actual);
}

/** Models with the smallest absolute error for this journey. */
export function closestModels(row: ResultRow): ModelKey[] {
  const errors = MODELS.map((m) => absError(row, m.key));
  const min = Math.min(...errors);
  return MODELS.filter((_, i) => errors[i] - min < 1e-9).map((m) => m.key);
}

export function computeStats(rows: ResultRow[]): StudyStats | null {
  if (rows.length === 0) return null;
  const n = rows.length;
  const closest = rows.map(closestModels);

  const models = MODELS.map(({ key, label }) => {
    const errors = rows.map((r) => r.predictions[key] - r.actual);
    return {
      key,
      label,
      mae: errors.reduce((s, e) => s + Math.abs(e), 0) / n,
      rmse: Math.sqrt(errors.reduce((s, e) => s + e * e, 0) / n),
      bias: errors.reduce((s, e) => s + e, 0) / n,
      closestCount: closest.filter((c) => c.length === 1 && c[0] === key).length,
    };
  });

  const minMae = Math.min(...models.map((m) => m.mae));
  return {
    journeys: n,
    participants: new Set(rows.map((r) => r.participantId)).size,
    models,
    best: models.filter((m) => m.mae - minMae < 1e-9).map((m) => m.key),
    tiedCount: closest.filter((c) => c.length > 1).length,
  };
}

/** CSV of the result rows, for analysis in Excel, R or Python. */
export function toCsv(rows: ResultRow[]): string {
  const header = [
    "created_at",
    "completed_at",
    "participant_id",
    "crowding",
    "noise",
    "temperature_c",
    "thermal_rating_legacy",
    "seating",
    "duration",
    "conditions_changed",
    "actual_discomfort",
    "fuzzy_prediction",
    "weighted_prediction",
    "equal_weighted_prediction",
    "fuzzy_abs_error",
    "weighted_abs_error",
    "equal_weighted_abs_error",
  ];
  const lines = rows.map((r) =>
    [
      r.createdAt,
      r.completedAt,
      r.participantId,
      r.crowding,
      r.noise,
      r.temperatureC ?? "",
      r.thermalRating ?? "",
      r.seating,
      r.duration,
      r.conditionsChanged,
      r.actual,
      r.predictions.fuzzy,
      r.predictions.weighted,
      r.predictions.equalWeighted,
      absError(r, "fuzzy").toFixed(4),
      absError(r, "weighted").toFixed(4),
      absError(r, "equalWeighted").toFixed(4),
    ].join(","),
  );
  return [header.join(","), ...lines].join("\n");
}
