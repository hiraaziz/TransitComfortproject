import { deleteJourney, listJourneys } from "@/lib/server/journeys";
import { isResearcher, isResearcherLoginConfigured, researcherRowKey } from "@/lib/server/researcherAuth";

/**
 * DELETE /api/researcher/journeys/:key: delete one journey from the study (researcher only).
 * The key is the opaque row key from GET /api/researcher/results, never the journey id.
 */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/researcher/journeys/[key]">) {
  if (!isResearcherLoginConfigured()) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }
  if (!(await isResearcher())) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const key = (await ctx.params).key;
  if (!/^[0-9a-f]{32}$/.test(key)) return Response.json({ error: "Invalid entry." }, { status: 400 });

  try {
    const journey = (await listJourneys()).find((j) => researcherRowKey(j.journey_id) === key);
    if (!journey || !(await deleteJourney(journey.journey_id))) {
      return Response.json({ error: "This entry no longer exists. Refresh the results." }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Journey deletion failed", error);
    return Response.json({ error: "Could not delete the entry." }, { status: 500 });
  }
}
