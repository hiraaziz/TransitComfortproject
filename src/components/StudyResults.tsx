"use client";

import { useEffect, useState, type ButtonHTMLAttributes, type FormEvent } from "react";

import { absError, closestModels, computeStats, MODELS, toCsv, type ModelKey, type ResultRow } from "@/lib/analysis";
import { Alert, Button } from "./ui";

type State =
  | { status: "loading" }
  | { status: "locked" }
  | { status: "not_configured" }
  | { status: "error"; message: string }
  | { status: "ready"; rows: ResultRow[]; inProgressCount: number };

/** The table highlights whichever of these two models is nearer to the actual rating (both when tied). */
const COMPARED_MODELS: readonly ModelKey[] = ["fuzzy", "weighted"];

const MODEL_COLORS: Record<ModelKey, string> = {
  fuzzy: "text-teal-700",
  weighted: "text-slate-700",
  equalWeighted: "text-indigo-700",
};

/** Password-protected table of all completed journeys with every model's prediction and error. */
export function StudyResults() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/researcher/results", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.status === 401) setState({ status: "locked" });
        else if (res.status === 503) setState({ status: "not_configured" });
        else if (!res.ok) setState({ status: "error", message: body.error ?? "Could not load study results." });
        else setState({ status: "ready", rows: body.completed, inProgressCount: body.inProgressCount });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error", message: "Could not load study results." });
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const refresh = () => setReload((n) => n + 1);

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">Study results</h2>
        <p className="text-slate-600">
          Every completed journey with the participant&apos;s actual rating and the prediction from each model.
        </p>
      </div>

      {state.status === "loading" && <p className="text-slate-500">Loading study results…</p>}
      {state.status === "not_configured" && (
        <Alert tone="info">
          Study results are locked. Set <code>RESEARCHER_PASSWORD</code> in <code>.env.local</code> (or in your hosting
          provider&apos;s environment variables) and restart the server.
        </Alert>
      )}
      {state.status === "locked" && <LoginForm onSignedIn={refresh} />}
      {state.status === "error" && (
        <div className="space-y-3">
          <Alert tone="error">{state.message}</Alert>
          <Button variant="secondary" onClick={refresh}>
            Try again
          </Button>
        </div>
      )}
      {state.status === "ready" && (
        <ResultsView rows={state.rows} inProgressCount={state.inProgressCount} onRefresh={refresh} />
      )}
    </section>
  );
}

function LoginForm({ onSignedIn }: { onSignedIn: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/researcher/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    setSubmitting(false);
    if (res?.ok) {
      setPassword("");
      onSignedIn();
    } else {
      const body = await res?.json().catch(() => ({}));
      setError(body?.error ?? "Could not sign in. Please try again.");
    }
  }

  return (
    <form onSubmit={submit} className="max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <p className="text-sm text-slate-600">Participant data is restricted to researchers.</p>
      <label className="block">
        <span className="font-medium">Researcher password</span>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
        />
      </label>
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="submit" disabled={submitting || password === ""}>
        {submitting ? "Signing in…" : "Show study results"}
      </Button>
    </form>
  );
}

function ResultsView({
  rows,
  inProgressCount,
  onRefresh,
}: {
  rows: ResultRow[];
  inProgressCount: number;
  onRefresh: () => void;
}) {
  // "" = all participants. Entries keep their number (#) from the full list when filtered.
  const [participant, setParticipant] = useState("");
  const participants = [...new Set(rows.map((r) => r.participantId))].sort();
  const selected = participants.includes(participant) ? participant : "";
  const entries = rows.map((row, index) => ({ row, number: index + 1 })).filter((e) => !selected || e.row.participantId === selected);
  const shown = entries.map((e) => e.row);
  const stats = computeStats(shown);

  function downloadCsv() {
    const blob = new Blob([toCsv(shown)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `transitcomfort-results-${selected ? `${selected}-` : ""}${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function signOut() {
    await fetch("/api/researcher/session", { method: "DELETE" }).catch(() => null);
    onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm">
          <span className="font-medium text-slate-700">Participant</span>
          <select
            value={selected}
            onChange={(e) => setParticipant(e.target.value)}
            disabled={participants.length === 0}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
          >
            <option value="">All participants ({rows.length})</option>
            {participants.map((id) => (
              <option key={id} value={id}>
                {id} ({rows.filter((r) => r.participantId === id).length})
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <SmallButton onClick={onRefresh}>Refresh</SmallButton>
          <SmallButton onClick={downloadCsv} disabled={shown.length === 0}>
            Download CSV
          </SmallButton>
          <SmallButton onClick={signOut}>Sign out</SmallButton>
        </div>
      </div>

      {!stats ? (
        <Alert tone="info">
          No completed journeys yet.
          {inProgressCount > 0 && ` ${inProgressCount} journey(s) started but not completed.`}
        </Alert>
      ) : (
        <>
          {selected && (
            <Alert tone="info">
              Showing only participant <strong>{selected}</strong>. The figures below and the CSV download cover this
              participant&apos;s journeys only.
            </Alert>
          )}
          <Summary stats={stats} inProgressCount={selected ? 0 : inProgressCount} />
          <ResultsTable entries={entries} onDeleted={onRefresh} />
        </>
      )}
    </div>
  );
}

function Summary({ stats, inProgressCount }: { stats: NonNullable<ReturnType<typeof computeStats>>; inProgressCount: number }) {
  const best = stats.models.filter((m) => stats.best.includes(m.key));
  const ranked = [...stats.models].sort((a, b) => a.mae - b.mae);

  return (
    <div className="space-y-4">
      <p className="text-slate-700">
        <strong>{stats.journeys}</strong> completed journeys from <strong>{stats.participants}</strong> participants
        {inProgressCount > 0 && <> ({inProgressCount} started but not completed)</>}.{" "}
        {best.length === 1 ? (
          <>
            <strong className={MODEL_COLORS[best[0].key]}>{best[0].label}</strong> has the lowest mean absolute error
            ({best[0].mae.toFixed(2)} vs. {ranked.slice(1).map((m) => `${m.label.toLowerCase()} ${m.mae.toFixed(2)}`).join(", ")}).
          </>
        ) : (
          <>
            {best.map((m) => m.label).join(" and ")} are tied for the lowest mean absolute error ({best[0].mae.toFixed(2)}).
          </>
        )}
      </p>

      <div className="grid gap-4 md:grid-cols-3">
        {stats.models.map((m) => {
          const isBest = stats.best.includes(m.key);
          return (
            <div
              key={m.key}
              className={`rounded-xl border bg-white p-4 ${isBest ? "border-teal-500 ring-1 ring-teal-500" : "border-slate-200"}`}
            >
              <div className="flex items-center justify-between">
                <p className={`font-semibold ${MODEL_COLORS[m.key]}`}>{m.label}</p>
                {isBest && <span className="rounded-full bg-teal-600 px-2 py-0.5 text-xs text-white">Lowest error</span>}
              </div>
              <p className="mt-2 text-3xl font-semibold tabular-nums">{m.mae.toFixed(2)}</p>
              <p className="text-sm text-slate-500">mean absolute error (MAE)</p>
              <dl className="mt-3 grid grid-cols-2 gap-1 text-sm tabular-nums">
                <dt className="text-slate-500">RMSE</dt>
                <dd className="text-right">{m.rmse.toFixed(2)}</dd>
                <dt className="text-slate-500">Bias</dt>
                <dd className="text-right">{m.bias >= 0 ? "+" : "−"}{Math.abs(m.bias).toFixed(2)}</dd>
                <dt className="text-slate-500">Closest in</dt>
                <dd className="text-right">
                  {m.closestCount} / {stats.journeys}
                </dd>
              </dl>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-slate-500">
        Error = prediction − actual rating. Bias above 0 means the model overestimates discomfort on average. &ldquo;Closest
        in&rdquo; counts journeys where that model alone was nearest to the actual rating
        {stats.tiedCount > 0 && ` (${stats.tiedCount} tied)`}. With a small number of journeys, treat differences
        between models as indicative.
      </p>
    </div>
  );
}

function ResultsTable({
  entries,
  onDeleted,
}: {
  entries: { row: ResultRow; number: number }[];
  onDeleted: () => void;
}) {
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(row: ResultRow, number: number) {
    const when = new Date(row.completedAt).toLocaleString();
    if (!window.confirm(`Delete entry #${number} (${row.participantId}, ${when})? This cannot be undone.`)) return;
    setDeleting(row.rowKey);
    setError(null);
    const res = await fetch(`/api/researcher/journeys/${row.rowKey}`, { method: "DELETE" }).catch(() => null);
    setDeleting(null);
    if (res?.ok || res?.status === 404) {
      onDeleted();
    } else {
      const body = await res?.json().catch(() => ({}));
      setError(body?.error ?? "Could not delete the entry. Please try again.");
    }
  }

  return (
    <div className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">Completed</th>
              <th className="px-3 py-2 font-medium">Participant</th>
              <th
                className="px-3 py-2 font-medium"
                title="Crowding (0–10) / noise (0–10) / temperature in °C (older journeys: thermal-discomfort rating 0–10)"
              >
                C / N / T
              </th>
              <th className="px-3 py-2 font-medium">Seating</th>
              <th className="px-3 py-2 text-right font-medium">Min</th>
              <th className="bg-amber-50 px-3 py-2 text-right font-medium text-amber-900">Actual</th>
              {MODELS.map((m) => (
                <th key={m.key} className={`px-3 py-2 text-right font-medium ${MODEL_COLORS[m.key]}`}>
                  {m.label}
                  <span className="block text-xs font-normal text-slate-400">prediction (error)</span>
                </th>
              ))}
              <th className="px-3 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {entries.map(({ row: r, number }) => {
              const closest = closestModels(r, COMPARED_MODELS);
              return (
                <tr key={r.rowKey} className="border-t border-slate-100">
                  <td className="px-3 py-2 text-slate-400">{number}</td>
                  <td className="whitespace-nowrap px-3 py-2">{new Date(r.completedAt).toLocaleString()}</td>
                  <td className="px-3 py-2 font-mono text-xs">{r.participantId}</td>
                  <td className="px-3 py-2">
                    {r.crowding} / {r.noise} /{" "}
                    {r.temperatureC !== null ? `${r.temperatureC} °C` : `${r.thermalRating} (rating)`}
                  </td>
                  <td className="px-3 py-2 capitalize">{r.seating}</td>
                  <td className="px-3 py-2 text-right">{r.duration}</td>
                  <td className="bg-amber-50 px-3 py-2 text-right font-semibold">{r.actual}</td>
                  {MODELS.map((m) => {
                    const isClosest = closest.includes(m.key);
                    const err = r.predictions[m.key] - r.actual;
                    return (
                      <td
                        key={m.key}
                        className={`px-3 py-2 text-right ${isClosest ? "bg-green-100 font-semibold" : ""}`}
                        title={isClosest ? "Nearer to the actual rating (fuzzy logic vs. weighted)" : undefined}
                      >
                        {r.predictions[m.key].toFixed(2)}{" "}
                        <span className="text-xs text-slate-500">
                          ({err >= 0 ? "+" : "−"}
                          {absError(r, m.key).toFixed(2)})
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => remove(r, number)}
                      disabled={deleting !== null}
                      className="rounded-md border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deleting === r.rowKey ? "Deleting…" : "Delete"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
          Green cells mark which of fuzzy logic and weighted is nearer to the participant&apos;s actual rating (both
          when tied).
        </p>
      </div>
    </div>
  );
}

function SmallButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400"
    />
  );
}
