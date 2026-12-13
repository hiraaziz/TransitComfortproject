/** The fixed participant IDs handed out to the study's participants (P01–P15). */
export const PARTICIPANT_IDS: readonly string[] = Array.from(
  { length: 15 },
  (_, i) => `P${String(i + 1).padStart(2, "0")}`,
);

/**
 * Normalize what a participant typed ("p3", "P03", " 3 ") to a known ID such as "P03",
 * or return null if it is not one of the study's IDs.
 */
export function parseParticipantId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^p?0*(\d{1,2})$/i.exec(value.trim());
  if (!match) return null;
  const id = `P${match[1].padStart(2, "0")}`;
  return PARTICIPANT_IDS.includes(id) ? id : null;
}
