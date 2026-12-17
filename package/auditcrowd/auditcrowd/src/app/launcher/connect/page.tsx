"use client";

// /launcher/connect: the browser half of the launcher's sign-in (docs/launcher.md).
//
// The launcher opens this page with its PKCE challenge (c), its state (s), the computer's name
// (d) and its loopback port (p). The page is behind the session gate, so the person is signed
// in to ZeroBias here. When they press Authorize, the AuditCrowd API checks this session with
// ZeroBias and answers a one-time code bound to the challenge; the page hands the code back to
// the launcher on this computer. The launcher redeems it with its verifier and gets its own
// key. No credential ever goes into a URL, and the key never reaches this page.
//
// Opened without the launcher's parameters, the page offers to open the launcher, which then
// comes back here with them.

import { useState } from "react";
import Link from "next/link";
import { Loader2, MonitorCheck, ShieldAlert } from "lucide-react";
import AppToolbar from "@/components/ui/appToolbar";
import { useSession } from "@/context/session-context";
import { backendHeaders, ensureBackendSession } from "@/lib/backend";
import {
  callbackUrl, handoffError, LAUNCHER_CONNECT_URL, readConnectParams, type ConnectParams,
} from "@/lib/launcher";

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_BASE ?? "/backend";

type Phase = "start" | "ready" | "working" | "opened";

const muted = { color: "var(--muted, #8b9bbb)", fontSize: 13.5, lineHeight: 1.55 } as const;

export default function LauncherConnectPage() {
  const { user, org } = useSession();
  // Read once, in the browser: AuthGate mounts this page only after the session resolved, so
  // it is never rendered on the server.
  const [params] = useState<ConnectParams | null>(() =>
    typeof window === "undefined" ? null : readConnectParams(window.location.search));
  const [phase, setPhase] = useState<Phase>(params ? "ready" : "start");
  const [error, setError] = useState<string | null>(null);
  const [callback, setCallback] = useState<string | null>(null);

  async function authorize() {
    if (!params || !org?.id) return;
    setPhase("working");
    setError(null);
    try {
      if (!(await ensureBackendSession())) {
        setPhase("ready");
        setError("ZeroBias gave no session to this page. Reload it, or sign out and sign in again.");
        return;
      }
      const r = await fetch(`${BACKEND}/launcher/handoff`, {
        method: "POST",
        headers: { ...backendHeaders(), "dana-org-id": String(org.id), "Content-Type": "application/json" },
        body: JSON.stringify({ challenge: params.challenge, device: params.device }),
      });
      const body = await r.json().catch(() => null);
      if (!r.ok || typeof body?.code !== "string") {
        setPhase("ready");
        setError(handoffError(r.status, body));
        return;
      }
      const url = callbackUrl(params, body.code);
      setCallback(url);
      setPhase("opened");
      window.location.href = url;
    } catch (err) {
      setPhase("ready");
      setError(`Could not reach AuditCrowd: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // The client answers Email objects, not strings.
  const email = user?.emails?.[0] != null ? String(user.emails[0]) : undefined;

  return (
    <div className="ac-shell">
      <AppToolbar />
      <main className="ac-main ac-wrap">
        <header className="ac-head">
          <span className="pill"><span className="dot" /> AuditCrowd Launcher</span>
          <h1>Sign in the launcher</h1>
          <p className="sub">
            {params ? <>For <b>{params.device}</b>. </> : null}
            The launcher gets its own ZeroBias key, made for you and listed under your API keys, where you can revoke it.
          </p>
        </header>

        <section className="ac-grid-cards">
          <div className="card glass col-6">
            <div className="c-head">
              <span className="c-ic"><MonitorCheck /></span>
              <div>
                <div className="c-title">{user?.name ?? email ?? "Your ZeroBias account"}</div>
                <div className="c-sub">{email && user?.name ? `${email} · ` : ""}{org?.name ?? "—"}</div>
              </div>
            </div>

            {phase === "start" && (
              <>
                <p style={muted}>
                  Open the launcher on this computer. It comes back to this page to ask for your approval, then signs
                  itself in. No launcher yet? <Link href="/download" style={{ color: "var(--cyan, #22E0FF)" }}>Download it</Link>.
                </p>
                <a className="btn btn-neon" href={LAUNCHER_CONNECT_URL}><MonitorCheck size={16} /> Open the launcher</a>
              </>
            )}

            {(phase === "ready" || phase === "working") && (
              <>
                <p style={muted}>
                  Authorize the launcher on this computer to work as you in <b>{org?.name ?? "your organization"}</b>.
                  To use another organization, switch it from the menu first.
                </p>
                <button className="btn btn-neon" onClick={authorize} disabled={phase === "working" || !org?.id}>
                  {phase === "working" ? <Loader2 size={16} className="spin" /> : <MonitorCheck size={16} />} Authorize the launcher
                </button>
              </>
            )}

            {phase === "opened" && callback && (
              <>
                <p style={muted}>
                  {params?.port
                    ? <>Handing the sign-in to the launcher on this computer. If nothing happens, press the button.</>
                    : <>Your browser asks whether to open AuditCrowd Launcher: choose <b>Open</b>.</>}
                  {" "}This step works once, within one minute; after that, start again from the launcher.
                </p>
                <a className="btn btn-neon" href={callback}><MonitorCheck size={16} /> Open the launcher</a>
              </>
            )}

            {error && (
              <p role="alert" style={{ ...muted, color: "#fca5a5", display: "flex", gap: 8 }}>
                <ShieldAlert size={16} style={{ flex: "none", marginTop: 2 }} /> {error}
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
