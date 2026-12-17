import { localDevAuthorization } from "./local-dev";
import { DANA_SESSION_ID_KEY, readSessionId } from "./session-id";

/**
 * Makes sure the session id is stored before a call that cannot do without it. The client stores
 * it on start, but not in every version; this is the same request it makes, with the host's cookie.
 */
export async function ensureBackendSession(): Promise<boolean> {
  if (backendHeaders().Authorization) return true;
  try {
    const r = await fetch("/api/dana/me/session", { credentials: "same-origin" });
    const id = r.ok ? readSessionId(await r.text()) : null;
    if (id) window.sessionStorage.setItem(DANA_SESSION_ID_KEY, id);
  } catch {
    // Offline or storage blocked: reported below as "no session".
  }
  return Boolean(backendHeaders().Authorization);
}

/**
 * Auth headers for calls to the AuditCrowd backend (`NEXT_PUBLIC_BACKEND_BASE`).
 *
 * The backend's ZB seam is token-agnostic — it forwards whatever credential we send to
 * ZeroBias's `/dana/me` for validation. Two sources, in order:
 *
 *  - Local dev: the developer's session id or API key (lib/local-dev.ts).
 *  - Deployed (uat/qa/prod): the signed-in user's OWN ZeroBias session id, which the v2
 *    client keeps in `sessionStorage['dana-session-id']` (`Authorization: Session <id>`).
 *    This is what makes the backend resolve the REAL logged-in user instead of falling
 *    back to its shared service identity.
 *
 * No credential at all (SSR, or storage unavailable) sends no header — the backend then
 * resolves its service identity, exactly as before.
 */
export function backendHeaders(): Record<string, string> {
  const dev = localDevAuthorization();
  if (dev) return { Authorization: dev };
  try {
    const sid = typeof window !== "undefined"
      ? window.sessionStorage.getItem(DANA_SESSION_ID_KEY)
      : null;
    if (sid) return { Authorization: `Session ${sid}` };
  } catch {
    // sessionStorage can throw in sandboxed iframes — treat as "no credential".
  }
  return {};
}
