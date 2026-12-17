/** Where the ZeroBias v2 client keeps the signed-in user's session id (per tab). */
export const DANA_SESSION_ID_KEY = "dana-session-id";

/** The session id in ZeroBias's `GET /dana/me/session` answer: a JSON string, or the bare id. */
export function readSessionId(text: string): string | null {
  let id: unknown = text.trim();
  try {
    id = JSON.parse(text);
  } catch {
    // Not JSON: the bare id.
  }
  return typeof id === "string" && /^[^\s<>{}"]{8,4096}$/.test(id) ? id : null;
}
