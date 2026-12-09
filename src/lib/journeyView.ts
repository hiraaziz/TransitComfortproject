import { discomfortLabel, explainPrediction, predictFuzzy } from "@/lib/models";
import type { JourneyRow } from "@/lib/server/journeys";

/**
 * What the participant's browser may see about a journey.
 * Predictions are revealed only after the journey is completed, so they
 * cannot influence the participant's own rating.
 */
export type JourneyView =
  | { journeyId: string; status: "in_progress" }
  | {
      journeyId: string;
      status: "completed";
      summary: {
        actualDiscomfort: number;
        predictedDiscomfort: number;
        label: string;
        explanation: string | null;
      };
    };

export function toJourneyView(row: JourneyRow): JourneyView {
  if (row.completed_at === null) return { journeyId: row.journey_id, status: "in_progress" };

  let explanation: string | null = null;
  // Legacy journeys stored a 0–10 thermal rating, which the current model cannot explain.
  if (row.temperature_c !== null) {
    try {
      const { crowding, noise, temperature_c, seating, duration } = row;
      explanation = explainPrediction(predictFuzzy({ crowding, noise, temperature: temperature_c, seating, duration }));
    } catch (error) {
      console.error("Explanation failed", error);
    }
  }

  const predicted = Number(row.fuzzy_prediction);
  return {
    journeyId: row.journey_id,
    status: "completed",
    summary: {
      actualDiscomfort: Number(row.actual_discomfort),
      predictedDiscomfort: predicted,
      label: discomfortLabel(predicted),
      explanation,
    },
  };
}
