"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useSession } from "@/context/session-context";
import { env } from "@/lib/env";
import { saveLocalDevSession } from "@/lib/local-dev";

/**
 * Blocks the app until we have an authenticated user.
 *
 * We render NOTHING app-facing until `user` resolves because:
 *  - In uat/qa/prod, if there is no session the client has already redirected
 *    the browser to the platform login (see docs/authentication.md), so this
 *    screen shows only for the brief moment before that navigation.
 *  - In local dev, `whoAmI()` resolves from the API-key interceptor.
 *
 * No custom login form — the platform owns login.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { user, devError } = useSession();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, []);

  if (user) return <>{children}</>;

  if (devError) {
    return (
      <div className="gate">
        <LocalDevSignIn problem={devError} />
      </div>
    );
  }

  return (
    <div className="gate">
      <div className="gate-card">
        <div className="spinner" aria-hidden />
        <p>Connecting to ZeroBias…</p>
        {slow && (
          <p style={{ opacity: 0.8 }}>
            Still connecting. If this persists you may not have a valid session
            (prod) or API key (local dev). Check <code>.env.development</code>.
          </p>
        )}
      </div>
    </div>
  );
}

/** Localhost only: the platform's sign-in cannot finish here, so the developer pastes their own
 *  session id. It stays in this browser and is sent only to ZeroBias and the local backend. */
function LocalDevSignIn({ problem }: { problem: string }) {
  const [id, setId] = useState("");
  const [bad, setBad] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (saveLocalDevSession(id)) window.location.reload();
    else setBad(true);
  }

  return (
    <form className="card glass" onSubmit={submit} style={{ maxWidth: 480, textAlign: "left", color: "var(--text, #eaf0fb)", fontSize: 14, lineHeight: 1.55, display: "grid", gap: 10 }}>
      <p role="alert">{problem}</p>
      <p style={{ opacity: 0.8 }}>
        Sign in at <a href={env.devApiOrigin} target="_blank" rel="noreferrer">{env.devApiOrigin.replace("https://", "")}</a>, copy{" "}
        <code>dana-session-id</code> from its session storage and paste it here. Or set <code>NEXT_PUBLIC_API_KEY</code> in{" "}
        <code>.env.development</code>. <code>/download</code> needs neither.
      </p>
      <input type="password" value={id} onChange={(e) => { setId(e.target.value); setBad(false); }} aria-label="dana-session-id"
        placeholder="dana-session-id" autoComplete="off" autoFocus
        style={{ width: "100%", padding: "10px 12px", borderRadius: 10, border: "1px solid rgba(255,255,255,.2)", background: "rgba(0,0,0,.3)", color: "inherit" }} />
      {bad && <p role="alert" style={{ color: "#fca5a5" }}>That does not look like a session id.</p>}
      <button className="btn btn-neon" type="submit">Continue</button>
    </form>
  );
}
