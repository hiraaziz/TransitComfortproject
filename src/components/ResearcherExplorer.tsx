"use client";

import { useState } from "react";

import {
  formatLevel,
  predictFuzzy,
  predictWeighted,
  RULES,
  TEMPERATURE_MAX,
  TEMPERATURE_MIN,
  weightedContributions,
  type FuzzyResult,
  type JourneyConditions,
  type Seating,
} from "@/lib/models";
import { Alert, Button, ChoiceGroup, Details, Metric, ProgressBar, Slider } from "./ui";

const FACTOR_LABELS: Record<string, string> = {
  crowding: "Crowding",
  noise: "Noise",
  temperature: "Temperature",
  seating: "Seating",
  duration: "Duration",
};

interface Prediction {
  inputs: JourneyConditions;
  weighted: number;
  fuzzy: FuzzyResult;
}

/** Interactive model comparison. Runs entirely in the browser and writes nothing to the database. */
export function ResearcherExplorer() {
  const [crowding, setCrowding] = useState(5);
  const [noise, setNoise] = useState(5);
  const [temperature, setTemperature] = useState(21);
  const [seating, setSeating] = useState<Seating>("seated");
  const [duration, setDuration] = useState(45);
  const [prediction, setPrediction] = useState<Prediction | null>(null);

  function predict() {
    const inputs: JourneyConditions = { crowding, noise, temperature, seating, duration };
    setPrediction({ inputs, weighted: predictWeighted(inputs), fuzzy: predictFuzzy(inputs) });
  }

  return (
    <div className="space-y-10">
      <section className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold">Explore your journey</h2>
          <p className="text-slate-600">Adjust the journey conditions to compare the two discomfort prediction models.</p>
        </div>
        <div className="grid gap-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:grid-cols-2">
          <div className="space-y-6">
            <Slider label="Passenger crowding" hint="0 = Almost empty, 10 = Extremely crowded" value={crowding} min={0} max={10} onChange={setCrowding} />
            <Slider label="Perceived noise" hint="0 = Very quiet, 10 = Extremely noisy" value={noise} min={0} max={10} onChange={setNoise} />
            <Slider
              label="Temperature in the train"
              hint="Comfortable around 20–23 °C; discomfort rises when colder or hotter"
              unit="°C"
              value={temperature}
              min={TEMPERATURE_MIN}
              max={TEMPERATURE_MAX}
              onChange={setTemperature}
            />
          </div>
          <div className="space-y-6">
            <ChoiceGroup
              name="seating"
              label="Seating situation"
              options={[
                { value: "seated", label: "Seated" },
                { value: "standing", label: "Standing" },
              ]}
              value={seating}
              onChange={setSeating}
            />
            <Slider label="Journey duration" unit="min" value={duration} min={30} max={60} onChange={setDuration} />
          </div>
        </div>
        <Button onClick={predict}>Predict discomfort</Button>
      </section>

      {prediction && <Results prediction={prediction} />}
    </div>
  );
}

function Results({ prediction }: { prediction: Prediction }) {
  const { inputs, weighted, fuzzy } = prediction;
  const contributions = weightedContributions(inputs);
  const diff = fuzzy.score - weighted;

  return (
    <>
      <section className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold">Prediction results</h2>
          <p className="text-sm text-slate-500">
            Results for: Crowding {inputs.crowding}, Noise {inputs.noise}, Temperature {inputs.temperature} °C,{" "}
            {inputs.seating === "seated" ? "Seated" : "Standing"}, {inputs.duration} minutes.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Metric label="Weighted model" value={`${weighted.toFixed(2)}/10`} />
          <Metric label="Fuzzy model" value={`${fuzzy.score.toFixed(2)}/10`} />
          <Metric label="Difference (fuzzy − weighted)" value={`${diff >= 0 ? "+" : "−"}${Math.abs(diff).toFixed(2)}`} />
        </div>
        <BarChart
          bars={[
            { label: "Weighted", value: weighted, color: "bg-slate-500" },
            { label: "Fuzzy", value: fuzzy.score, color: "bg-teal-600" },
          ]}
        />
        <p className="text-sm text-slate-500">A higher score indicates greater predicted passenger discomfort.</p>
      </section>

      <section className="space-y-6">
        <h2 className="text-2xl font-semibold">Why these predictions?</h2>
        <div className="grid gap-8 md:grid-cols-2">
          <div className="space-y-3">
            <h3 className="text-lg font-semibold">Weighted model</h3>
            <p className="text-slate-600">
              The weighted model calculates discomfort by combining independent contributions from the five journey
              conditions.
            </p>
            <table className="w-full overflow-hidden rounded-lg border border-slate-200 bg-white text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Factor</th>
                  <th className="px-3 py-2 text-right font-medium">Weight</th>
                  <th className="px-3 py-2 text-right font-medium">Contribution</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {contributions.map((c) => (
                  <tr key={c.factor} className="border-t border-slate-100">
                    <td className="px-3 py-2">{FACTOR_LABELS[c.factor]}</td>
                    <td className="px-3 py-2 text-right">{c.weight.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right">{c.contribution.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3">
            <h3 className="text-lg font-semibold">Fuzzy model</h3>
            <p className="text-slate-600">
              The fuzzy model evaluates overlapping linguistic categories and interactions between journey conditions.
            </p>
            <p>
              <strong>Activated rules:</strong> {fuzzy.totalActiveRules} / {RULES.length}
            </p>
            {fuzzy.activeRules.map((rule, i) => (
              <Details key={rule.ruleId} open={i === 0} summary={`Rule ${i + 1} (${rule.ruleId}) · Activation: ${rule.activation.toFixed(2)}`}>
                <p className="font-semibold">IF</p>
                <ul className="mb-2 list-disc pl-5">
                  <li>Crowding is <strong>{rule.crowding}</strong></li>
                  <li>Noise is <strong>{rule.noise}</strong></li>
                  <li>Temperature is <strong>{rule.temperature}</strong></li>
                  <li>Passenger is <strong>{rule.seating}</strong></li>
                  <li>Duration is <strong>{rule.duration}</strong></li>
                </ul>
                <p>
                  <span className="font-semibold">THEN</span> discomfort is <strong>{formatLevel(rule.discomfort)}</strong>
                </p>
                <div className="mt-3">
                  <ProgressBar value={rule.activation} />
                </div>
              </Details>
            ))}
            <p className="text-sm text-slate-500">
              The strongest activated rules are shown for interpretability. The final prediction uses all activated
              rules.
            </p>
          </div>
        </div>
        <Alert tone="info">These predictions are model estimates, not measurements of actual passenger discomfort.</Alert>
      </section>
    </>
  );
}

function BarChart({ bars }: { bars: { label: string; value: number; color: string }[] }) {
  return (
    <figure className="rounded-2xl border border-slate-200 bg-white p-6" aria-label="Predicted discomfort by model">
      <div className="flex h-64 justify-around gap-8 border-b border-slate-300 pt-6">
        {bars.map((bar) => {
          const pct = (bar.value / 10) * 100;
          return (
            <div key={bar.label} className="relative flex h-full w-24 items-end">
              <div
                className={`${bar.color} w-full rounded-t-md transition-all`}
                style={{ height: `${pct}%` }}
                title={`${bar.label}: ${bar.value.toFixed(2)}`}
              />
              <span
                className="absolute inset-x-0 text-center text-sm font-semibold tabular-nums"
                style={{ bottom: `calc(${pct}% + 4px)` }}
              >
                {bar.value.toFixed(2)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-around gap-8 text-sm text-slate-600">
        {bars.map((bar) => (
          <span key={bar.label} className="w-24 text-center">
            {bar.label}
          </span>
        ))}
      </div>
      <figcaption className="mt-2 text-center text-xs text-slate-500">Predicted discomfort (0–10)</figcaption>
    </figure>
  );
}
