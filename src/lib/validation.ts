import { TEMPERATURE_MAX, TEMPERATURE_MIN, type JourneyConditions, type Seating } from "@/lib/models";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Normalized (lower-case) UUID, or null if the value is not a UUID. */
export function parseUuid(value: unknown): string | null {
  return typeof value === "string" && UUID_RE.test(value.trim()) ? value.trim().toLowerCase() : null;
}

function intInRange(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : null;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/** Validate the body of POST /api/journeys. Sliders send whole numbers only. */
export function parseStartJourney(body: unknown): Parsed<JourneyConditions & { participantId: string }> {
  const b = (body ?? {}) as Record<string, unknown>;
  const participantId = parseUuid(b.participantId);
  const crowding = intInRange(b.crowding, 0, 10);
  const noise = intInRange(b.noise, 0, 10);
  const temperature = intInRange(b.temperature, TEMPERATURE_MIN, TEMPERATURE_MAX);
  const duration = intInRange(b.duration, 30, 60);
  const seating = typeof b.seating === "string" ? b.seating.trim().toLowerCase() : "";

  if (!participantId) return { ok: false, error: "participantId must be a UUID." };
  if (crowding === null || noise === null) {
    return { ok: false, error: "crowding and noise must be whole numbers from 0 to 10." };
  }
  if (temperature === null) {
    return {
      ok: false,
      error: `temperature must be a whole number of °C from ${TEMPERATURE_MIN} to ${TEMPERATURE_MAX}.`,
    };
  }
  if (duration === null) return { ok: false, error: "duration must be a whole number from 30 to 60." };
  if (seating !== "seated" && seating !== "standing") {
    return { ok: false, error: "seating must be 'seated' or 'standing'." };
  }

  return {
    ok: true,
    value: { participantId, crowding, noise, temperature, seating: seating as Seating, duration },
  };
}

/** Validate the body of POST /api/journeys/[id]/complete. */
export function parseCompleteJourney(body: unknown): Parsed<{ actualDiscomfort: number; conditionsChanged: boolean }> {
  const b = (body ?? {}) as Record<string, unknown>;
  const actualDiscomfort = intInRange(b.actualDiscomfort, 0, 10);
  if (actualDiscomfort === null) return { ok: false, error: "actualDiscomfort must be a whole number from 0 to 10." };
  if (typeof b.conditionsChanged !== "boolean") return { ok: false, error: "conditionsChanged must be true or false." };
  return { ok: true, value: { actualDiscomfort, conditionsChanged: b.conditionsChanged } };
}
