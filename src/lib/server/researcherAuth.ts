import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Minimal password gate for the researcher results (participant data).
 * The password comes from RESEARCHER_PASSWORD. The session cookie holds an HMAC
 * derived from it, so changing the password signs everyone out.
 * If RESEARCHER_PASSWORD is not set, the results stay locked.
 */
const COOKIE = "tc_researcher";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function password(): string | null {
  const value = process.env.RESEARCHER_PASSWORD?.trim();
  return value ? value : null;
}

function sessionToken(secret: string): string {
  return createHmac("sha256", secret).update("transitcomfort-researcher-session-v1").digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHmac("sha256", "compare").update(a).digest();
  const hb = createHmac("sha256", "compare").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Opaque key for one journey in the researcher view, so a row can be deleted without sending the
 * journey id (a bearer token) to the browser. Derived from the password: it cannot be turned back into
 * the journey id, and changes when the password changes.
 */
export function researcherRowKey(journeyId: string): string {
  const secret = password();
  if (!secret) throw new Error("RESEARCHER_PASSWORD is not set.");
  return createHmac("sha256", secret).update(`transitcomfort-row-v1:${journeyId}`).digest("hex").slice(0, 32);
}

export function isResearcherLoginConfigured(): boolean {
  return password() !== null;
}

export async function isResearcher(): Promise<boolean> {
  const secret = password();
  if (!secret) return false;
  const cookie = (await cookies()).get(COOKIE)?.value;
  return cookie !== undefined && safeEqual(cookie, sessionToken(secret));
}

/** Checks the password and, if correct, sets the session cookie. */
export async function signIn(attempt: string): Promise<boolean> {
  const secret = password();
  if (!secret || !safeEqual(attempt, secret)) return false;
  (await cookies()).set(COOKIE, sessionToken(secret), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
  return true;
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
