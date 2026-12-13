"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";

import type { JourneyView } from "@/lib/journeyView";
import type { Seating } from "@/lib/models";
import { parseParticipantId } from "@/lib/participants";
import { TEMPERATURE_MAX, TEMPERATURE_MIN } from "@/lib/models/thermal";
import { Alert, Button, ChoiceGroup, Details, Metric, ProgressBar, Slider } from "./ui";

const PARTICIPANT_KEY = "transitcomfort.participantId";
const ACTIVE_JOURNEY_KEY = "transitcomfort.activeJourneyId";

type Loaded = { id: string; view?: JourneyView; error?: string; canRestart?: boolean };

/**
 * Participant flow: start form → "journey started" → final rating → summary.
 * The journey id in the URL (?journey=…) survives refreshes and can be bookmarked.
 * It is a bearer token: anyone with the link can complete that journey.
 */
export function ParticipantFlow() {
  const router = useRouter();
  const journeyId = useSearchParams().get("journey");
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  // Resume an unfinished journey from this browser if the URL has no journey id.
  useEffect(() => {
    if (journeyId) return;
    const stored = localStorage.getItem(ACTIVE_JOURNEY_KEY);
    if (stored) router.replace(`/?journey=${encodeURIComponent(stored)}`);
  }, [journeyId, router]);

  useEffect(() => {
    if (!journeyId) return;
    let cancelled = false;
    fetch(`/api/journeys/${encodeURIComponent(journeyId)}`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok) {
          localStorage.setItem(ACTIVE_JOURNEY_KEY, body.journeyId);
          setLoaded({ id: journeyId, view: body as JourneyView });
        } else {
          setLoaded({
            id: journeyId,
            error: body.error ?? "We couldn't load your journey.",
            canRestart: res.status === 400 || res.status === 404,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoaded({ id: journeyId, error: "We couldn't load your journey. Please reconnect and refresh this page." });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [journeyId]);

  function restart() {
    localStorage.removeItem(ACTIVE_JOURNEY_KEY);
    setLoaded(null);
    router.replace("/");
  }

  if (!journeyId) {
    return <StartForm onStarted={(id) => router.replace(`/?journey=${encodeURIComponent(id)}`)} />;
  }

  if (loaded?.id !== journeyId) return <p className="text-slate-500">Loading your journey…</p>;

  if (loaded.error || !loaded.view) {
    return (
      <div className="space-y-4">
        <Alert tone="error">{loaded.error}</Alert>
        {loaded.canRestart && (
          <Button variant="secondary" onClick={restart}>
            Return to start
          </Button>
        )}
      </div>
    );
  }

  const view = loaded.view;
  if (view.status === "completed") return <Summary view={view} onRestart={restart} />;

  return (
    <InProgress
      key={view.journeyId}
      journeyId={view.journeyId}
      onCompleted={(completed) => setLoaded({ id: journeyId, view: completed })}
    />
  );
}

const noSubscribe = () => () => {};

function StartForm({ onStarted }: { onStarted: (journeyId: string) => void }) {
  // Prefill the ID last used in this browser (older versions stored a random UUID here, which is ignored).
  // Prefill the ID last used in this browser; null until the participant types something.
  const savedId = useSyncExternalStore(
    noSubscribe,
    () => parseParticipantId(localStorage.getItem(PARTICIPANT_KEY)) ?? "",
    () => "",
  );
  const [typedId, setTypedId] = useState<string | null>(null);
  const participantId = typedId ?? savedId;
  const [crowding, setCrowding] = useState(5);
  const [noise, setNoise] = useState(5);
  const [temperature, setTemperature] = useState(21);
  const [seating, setSeating] = useState<Seating | null>(null);
  const [duration, setDuration] = useState(45);
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ tone: "warning" | "error"; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const id = parseParticipantId(participantId);
    if (!id) {
      setMessage({ tone: "warning", text: "Please enter the participant ID you were given (P01–P15)." });
      return;
    }
    if (!consent || seating === null) {
      setMessage({ tone: "warning", text: "Please select your seating situation and confirm your agreement." });
      return;
    }
    setMessage(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/journeys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantId: id, crowding, noise, temperature, seating, duration }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error);
      localStorage.setItem(PARTICIPANT_KEY, id);
      localStorage.setItem(ACTIVE_JOURNEY_KEY, body.journeyId);
      onStarted(body.journeyId);
    } catch {
      setMessage({ tone: "error", text: "Could not register your journey. Please try again." });
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="space-y-3">
        <h2 className="text-2xl font-semibold">Start your journey</h2>
        <ProgressBar value={0} label="Step 1 of 2 · Journey start" />
        <p className="text-slate-700">
          At the beginning of a non-stop train ride lasting 30–60 minutes, tell us about your current conditions.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <label className="block">
          <span className="font-medium">Participant ID</span>
          <span className="block text-sm text-slate-500">The ID you were given for this study, e.g. P01</span>
          <input
            type="text"
            value={participantId}
            onChange={(e) => setTypedId(e.target.value)}
            onBlur={() => setTypedId(parseParticipantId(participantId) ?? participantId)}
            autoComplete="off"
            spellCheck={false}
            maxLength={8}
            className="mt-1 w-40 rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
          />
        </label>
        <Slider
          label="How crowded is the train?"
          hint="0 = Almost empty · 5 = Most seats occupied · 10 = Extremely crowded"
          value={crowding}
          min={0}
          max={10}
          onChange={setCrowding}
        />
        <Slider
          label="How noisy is it?"
          hint="0 = Very quiet · 5 = Moderately noisy · 10 = Extremely noisy"
          value={noise}
          min={0}
          max={10}
          onChange={setNoise}
        />
        <Slider
          label="What is the temperature in the train?"
          hint="Your best estimate · Most people find 20–23 °C comfortable"
          unit="°C"
          value={temperature}
          min={TEMPERATURE_MIN}
          max={TEMPERATURE_MAX}
          onChange={setTemperature}
        />
        <ChoiceGroup
          name="seating"
          label="Are you sitting or standing?"
          options={[
            { value: "seated", label: "Seated" },
            { value: "standing", label: "Standing" },
          ]}
          value={seating}
          onChange={setSeating}
        />
        <Slider
          label="Expected journey duration"
          unit="min"
          value={duration}
          min={30}
          max={60}
          onChange={setDuration}
        />
        <p className="text-sm text-slate-500">
          This voluntary academic study records journey conditions and discomfort ratings in a cloud database. Please
          do not enter personal details.
        </p>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-1 size-4 accent-teal-600"
          />
          <span>I agree to contribute my responses to this study.</span>
        </label>
        {message && <Alert tone={message.tone}>{message.text}</Alert>}
        <Button type="submit" disabled={submitting}>
          {submitting ? "Registering your journey…" : "Start journey"}
        </Button>
      </form>

      <Details summary="Already started a journey?">
        Reopen your original journey tab or bookmarked journey link to finish your rating.
      </Details>
    </section>
  );
}

function InProgress({ journeyId, onCompleted }: { journeyId: string; onCompleted: (view: JourneyView) => void }) {
  const [showCompletion, setShowCompletion] = useState(false);
  const [actual, setActual] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ tone: "warning" | "error"; text: string } | null>(null);

  if (!showCompletion) {
    return (
      <section className="space-y-4">
        <Alert tone="success">Your journey has started!</Alert>
        <ProgressBar value={0.5} label="Step 1 of 2 complete" />
        <p className="text-slate-700">Return to this page when you reach your destination.</p>
        <Alert tone="info">Keep this tab or bookmark this page to resume later. Keep your journey link private.</Alert>
        <Button onClick={() => setShowCompletion(true)}>Complete my journey</Button>
      </section>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (actual === null) {
      setMessage({ tone: "warning", text: "Please rate your overall discomfort." });
      return;
    }
    setMessage(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/journeys/${encodeURIComponent(journeyId)}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actualDiscomfort: actual }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error);
      onCompleted(body as JourneyView);
    } catch {
      setMessage({
        tone: "error",
        text: "Could not confirm submission. Refresh to check whether it was saved, then retry if needed.",
      });
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="space-y-3">
        <h2 className="text-2xl font-semibold">How was your journey?</h2>
        <ProgressBar value={1} label="Step 2 of 2 · Journey end" />
      </div>
      <form onSubmit={submit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <ChoiceGroup
          name="actual"
          label="Overall discomfort during the journey"
          hint="0 = Completely comfortable · 5 = Moderately uncomfortable · 10 = Extremely uncomfortable"
          options={Array.from({ length: 11 }, (_, i) => ({ value: i, label: String(i) }))}
          value={actual}
          onChange={setActual}
        />
        {message && <Alert tone={message.tone}>{message.text}</Alert>}
        <Button type="submit" disabled={submitting}>
          {submitting ? "Submitting…" : "Submit response"}
        </Button>
      </form>
    </section>
  );
}

function Summary({
  view,
  onRestart,
}: {
  view: Extract<JourneyView, { status: "completed" }>;
  onRestart: () => void;
}) {
  const { actualDiscomfort, predictedDiscomfort, label, explanation } = view.summary;
  return (
    <section className="space-y-6">
      <Alert tone="success">Thank you! Your response has been recorded.</Alert>
      <h2 className="text-2xl font-semibold">Your journey summary</h2>
      <div className="grid grid-cols-2 gap-4">
        <Metric label="Your experience" value={`${actualDiscomfort}/10`} />
        <Metric label="Predicted discomfort" value={`${predictedDiscomfort.toFixed(2)}/10`} />
      </div>
      <div className="space-y-2">
        <h3 className="text-lg font-semibold">{label} predicted discomfort</h3>
        <ProgressBar value={predictedDiscomfort / 10} />
        <p className="text-sm text-slate-500">0 = Completely comfortable · 10 = Extremely uncomfortable</p>
      </div>
      <div className="space-y-2">
        <h3 className="text-lg font-semibold">Why this estimate?</h3>
        {explanation ? (
          <p className="text-slate-700">{explanation}</p>
        ) : (
          <Alert tone="info">Your response is saved. The explanation is temporarily unavailable.</Alert>
        )}
        <p className="text-sm text-slate-500">
          This is a model estimate based on your conditions at the start, not a measurement of your experience.
        </p>
      </div>
      <Button variant="secondary" onClick={onRestart}>
        Record another journey
      </Button>
    </section>
  );
}
