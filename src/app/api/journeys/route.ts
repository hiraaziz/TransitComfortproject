import { EQUAL_WEIGHTS, predictFuzzy, predictWeighted } from "@/lib/models";
import { createJourney } from "@/lib/server/journeys";
import { parseStartJourney } from "@/lib/validation";

/** POST /api/journeys: start a journey. Predictions are computed here, never trusted from the client. */
export async function POST(request: Request) {
  const parsed = parseStartJourney(await request.json().catch(() => null));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  const { participantId, ...conditions } = parsed.value;

  try {
    const journeyId = await createJourney({
      participantId,
      ...conditions,
      weightedPrediction: predictWeighted(conditions),
      fuzzyPrediction: predictFuzzy(conditions).score,
      equalWeightedPrediction: predictWeighted(conditions, EQUAL_WEIGHTS),
    });
    return Response.json({ journeyId }, { status: 201 });
  } catch (error) {
    console.error("Registration failed", error);
    return Response.json({ error: "Could not register your journey. Please try again." }, { status: 500 });
  }
}
