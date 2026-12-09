import { toJourneyView } from "@/lib/journeyView";
import { getJourney } from "@/lib/server/journeys";
import { parseUuid } from "@/lib/validation";

/**
 * GET /api/journeys/:id: journey status for the participant.
 * The id is a bearer token: anyone with the journey link can view and complete it.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/journeys/[id]">) {
  const journeyId = parseUuid((await ctx.params).id);
  if (!journeyId) return Response.json({ error: "This journey link is invalid." }, { status: 400 });

  try {
    const row = await getJourney(journeyId);
    if (!row) return Response.json({ error: "This journey could not be found." }, { status: 404 });
    return Response.json(toJourneyView(row), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Journey lookup failed", error);
    return Response.json(
      { error: "We couldn't load your journey. Please reconnect and refresh this page." },
      { status: 500 },
    );
  }
}
