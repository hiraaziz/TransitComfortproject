import { Suspense } from "react";

import { ParticipantFlow } from "@/components/ParticipantFlow";
import { Details } from "@/components/ui";

export default function ParticipantPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-8 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold">🚆 TransitComfort</h1>
        <p className="mt-1 text-slate-500">Understanding passenger experiences on trains · University of Fribourg</p>
      </div>

      <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
        <ParticipantFlow />
      </Suspense>

      <Details summary="About this study">
        TransitComfort is an Urban Computing research project exploring how train conditions relate to perceived
        passenger discomfort. Participation is voluntary.
      </Details>
    </main>
  );
}
