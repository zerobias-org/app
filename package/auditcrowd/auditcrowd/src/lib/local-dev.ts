import { env } from "./env";
import { DANA_SESSION_ID_KEY, readSessionId } from "./session-id";

/**
 * Local dev only (every function answers null or does nothing when deployed): the credential used
 * on localhost, where the platform's sign-in cannot finish. Either
 *
 *  - a ZeroBias session id, the developer's own, copied from the platform's tab: the same
 *    credential the deployed app uses, so it is the faithful test; or
 *  - the API key in `.env.development`.
 *
 * The session id is kept in localStorage because the client's own place, sessionStorage, is per
 * tab, and the launcher opens its sign-in in a new one.
 */
const DEV_SESSION_KEY = "auditcrowd-dev-session";

function devSession(): string | null {
  try {
    const own = window.localStorage.getItem(DEV_SESSION_KEY);
    // With an API key, sessionStorage holds whatever the client stored for that key: not a choice.
    const raw = own ?? (env.apiKey ? null : window.sessionStorage.getItem(DANA_SESSION_ID_KEY));
    return raw ? readSessionId(raw) : null;
  } catch {
    return null;
  }
}

/** The Authorization header for localhost, or null when there is no credential (or deployed). */
export function localDevAuthorization(): string | null {
  if (!env.isLocalDev || typeof window === "undefined") return null;
  const session = devSession();
  if (session) return `Session ${session}`;
  return env.apiKey ? `APIKey ${env.apiKey}` : null;
}

/** Keep a pasted session id. False when the text is not one. */
export function saveLocalDevSession(text: string): boolean {
  const id = env.isLocalDev ? readSessionId(text.trim().replace(/^Session\s+/i, "")) : null;
  if (!id) return false;
  window.localStorage.setItem(DEV_SESSION_KEY, id);
  window.sessionStorage.setItem(DANA_SESSION_ID_KEY, id);
  return true;
}

function forgetLocalDevSession() {
  window.localStorage.removeItem(DEV_SESSION_KEY);
  window.sessionStorage.removeItem(DANA_SESSION_ID_KEY);
}

/**
 * Why localhost cannot sign in, or null when it can. Asked before the ZeroBias client starts:
 * without a valid credential the client "redirects to the login", which on localhost is this same
 * page, so it reloads forever.
 */
export async function localDevProblem(): Promise<string | null> {
  if (!env.isLocalDev) return null;
  const authorization = localDevAuthorization();
  if (!authorization) return "Local development needs a ZeroBias session or API key.";
  const session = authorization.startsWith("Session ");
  try {
    const r = await fetch("/api/dana/me", { headers: { Authorization: authorization } });
    if (r.ok) {
      if (session) saveLocalDevSession(authorization);
      return null;
    }
    if (session && (r.status === 401 || r.status === 403)) {
      forgetLocalDevSession();
      return `ZeroBias refused that session (HTTP ${r.status}). It may have expired, or belong to another environment than ${env.devApiOrigin}.`;
    }
    return `ZeroBias (${env.devApiOrigin}) answered HTTP ${r.status} to your ${session ? "session" : "API key"}.`;
  } catch {
    return `Could not reach ZeroBias at ${env.devApiOrigin}.`;
  }
}
