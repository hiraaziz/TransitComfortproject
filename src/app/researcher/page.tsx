import type { Metadata } from "next";

import { ResearcherExplorer } from "@/components/ResearcherExplorer";
import { StudyResults } from "@/components/StudyResults";

export const metadata: Metadata = { title: "Researcher" };

export default function ResearcherPage() {
  return (
    <main className="mx-auto max-w-6xl space-y-12 px-4 py-10">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">🚆 TransitComfort | Researcher</h1>
        <p className="text-lg font-medium text-slate-700">Context-Aware Fuzzy Modeling of Passenger Discomfort</p>
        <p className="text-sm text-slate-500">Urban Computing | Design Science Research Project</p>
        <p className="text-slate-600">
          Compare how accurately the fuzzy logic and weighted scoring models predicted participants&apos; actual
          discomfort, and explore how journey conditions influence each model.
        </p>
      </div>

      <StudyResults />

      <hr className="border-slate-200" />

      <div className="space-y-2">
        <p className="text-sm text-slate-500">Model explorer · no participant records are written here.</p>
        <ResearcherExplorer />
      </div>
    </main>
  );
}
