import { isResearcherLoginConfigured, signIn, signOut } from "@/lib/server/researcherAuth";

/** POST /api/researcher/session: sign in with { password }. */
export async function POST(request: Request) {
  if (!isResearcherLoginConfigured()) {
    return Response.json({ error: "Set RESEARCHER_PASSWORD on the server to enable study results." }, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const attempt = typeof body?.password === "string" ? body.password : "";

  if (!(await signIn(attempt))) {
    await new Promise((resolve) => setTimeout(resolve, 750)); // slow down guessing
    return Response.json({ error: "Incorrect password." }, { status: 401 });
  }
  return Response.json({ ok: true });
}

/** DELETE /api/researcher/session: sign out. */
export async function DELETE() {
  await signOut();
  return Response.json({ ok: true });
}
