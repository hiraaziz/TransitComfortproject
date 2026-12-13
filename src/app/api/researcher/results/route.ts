import type { ResultRow } from "@/lib/analysis";
import { listJourneys } from "@/lib/server/journeys";
import { isResearcher, isResearcherLoginConfigured, researcherRowKey } from "@/lib/server/researcherAuth";

/**
 * GET /api/researcher/results: all completed journeys with the actual rating and
 * every model's prediction, for the researcher view. Requires the researcher session.
 * Journey ids are never returned: they are bearer tokens for completing journeys.
 */
export async function GET() {
  if (!isResearcherLoginConfigured()) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }
  if (!(await isResearcher())) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const journeys = await listJourneys();
    const completed: ResultRow[] = journeys
      .filter((j) => j.completed_at !== null && j.actual_discomfort !== null)
      .map((j) => ({
        rowKey: researcherRowKey(j.journey_id),
        createdAt: j.created_at,
        completedAt: j.completed_at as string,
        participantId: j.participant_id,
        crowding: j.crowding,
        noise: j.noise,
        temperatureC: j.temperature_c,
        thermalRating: j.temperature,
        seating: j.seating,
        duration: j.duration,
        actual: Number(j.actual_discomfort),
        predictions: {
          fuzzy: Number(j.fuzzy_prediction),
          weighted: Number(j.weighted_prediction),
          equalWeighted: Number(j.equal_weighted_prediction),
        },
      }));

    return Response.json(
      { completed, inProgressCount: journeys.length - completed.length },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Results lookup failed", error);
    return Response.json({ error: "Could not load study results." }, { status: 500 });
  }
}
