import { toJourneyView } from "@/lib/journeyView";
import { completeJourney } from "@/lib/server/journeys";
import { parseCompleteJourney, parseUuid } from "@/lib/validation";

/** POST /api/journeys/:id/complete: save the final rating (only once per journey). */
export async function POST(request: Request, ctx: RouteContext<"/api/journeys/[id]/complete">) {
  const journeyId = parseUuid((await ctx.params).id);
  if (!journeyId) return Response.json({ error: "This journey link is invalid." }, { status: 400 });

  const parsed = parseCompleteJourney(await request.json().catch(() => null));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  try {
    const row = await completeJourney(journeyId, parsed.value.actualDiscomfort, parsed.value.conditionsChanged);
    if (!row) {
      return Response.json({ error: "Journey not found or already completed." }, { status: 409 });
    }
    return Response.json(toJourneyView(row));
  } catch (error) {
    console.error("Completion failed", error);
    return Response.json(
      { error: "Could not confirm submission. Refresh to check whether it was saved, then retry if needed." },
      { status: 500 },
    );
  }
}
