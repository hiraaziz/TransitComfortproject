import "server-only";

import type { JourneyConditions, Seating } from "@/lib/models";
import { getSupabase } from "./supabase";

/** A row of the `journeys` table (see supabase/schema.sql). */
export interface JourneyRow {
  journey_id: string;
  participant_id: string;
  crowding: number;
  noise: number;
  /** Legacy 0–10 thermal-discomfort rating (journeys before temperature was asked in °C), else null. */
  temperature: number | null;
  /** Air temperature in °C (10–35); null for legacy journeys. */
  temperature_c: number | null;
  seating: Seating;
  duration: number;
  weighted_prediction: number;
  fuzzy_prediction: number;
  equal_weighted_prediction: number;
  actual_discomfort: number | null;
  created_at: string;
  completed_at: string | null;
}

interface NewJourney extends JourneyConditions {
  participantId: string;
  weightedPrediction: number;
  fuzzyPrediction: number;
  equalWeightedPrediction: number;
}

/** Store journey conditions and model predictions; returns the new journey id. */
export async function createJourney(journey: NewJourney): Promise<string> {
  const journeyId = crypto.randomUUID();
  const { error } = await getSupabase().from("journeys").insert({
    journey_id: journeyId,
    participant_id: journey.participantId,
    crowding: journey.crowding,
    noise: journey.noise,
    temperature_c: journey.temperature,
    seating: journey.seating,
    duration: journey.duration,
    weighted_prediction: journey.weightedPrediction,
    fuzzy_prediction: journey.fuzzyPrediction,
    equal_weighted_prediction: journey.equalWeightedPrediction,
  });
  if (error) throw new Error(`Journey could not be saved: ${error.message}`);
  return journeyId;
}

export async function getJourney(journeyId: string): Promise<JourneyRow | null> {
  const { data, error } = await getSupabase()
    .from("journeys")
    .select("*")
    .eq("journey_id", journeyId)
    .maybeSingle<JourneyRow>();
  if (error) throw new Error(`Journey lookup failed: ${error.message}`);
  return data;
}

/** All journeys, oldest first. Pages through the results (Supabase returns at most 1000 rows per request). */
export async function listJourneys(): Promise<JourneyRow[]> {
  const pageSize = 1000;
  const rows: JourneyRow[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await getSupabase()
      .from("journeys")
      .select("*")
      .order("created_at", { ascending: true })
      .order("journey_id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw new Error(`Journey listing failed: ${error.message}`);
    rows.push(...((data ?? []) as JourneyRow[]));
    if (!data || data.length < pageSize) return rows;
  }
}

/** Delete one journey (researcher only). Returns false if it no longer exists. */
export async function deleteJourney(journeyId: string): Promise<boolean> {
  const { data, error } = await getSupabase().from("journeys").delete().eq("journey_id", journeyId).select("journey_id");
  if (error) throw new Error(`Journey deletion failed: ${error.message}`);
  return (data ?? []).length > 0;
}

/**
 * Save the passenger's final rating. Returns null when the journey does not
 * exist or was already completed (a completed journey is never modified).
 */
export async function completeJourney(journeyId: string, actualDiscomfort: number): Promise<JourneyRow | null> {
  const { data, error } = await getSupabase()
    .from("journeys")
    .update({
      actual_discomfort: actualDiscomfort,
      completed_at: new Date().toISOString(),
    })
    .eq("journey_id", journeyId)
    .is("completed_at", null)
    .select()
    .maybeSingle<JourneyRow>();
  if (error) throw new Error(`Journey completion failed: ${error.message}`);
  return data;
}
