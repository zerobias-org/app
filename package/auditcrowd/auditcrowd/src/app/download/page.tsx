"use client";

// /download: the latest AuditCrowd Launcher, for anyone. Public (AppShell, PUBLIC_ROUTES): it
// never starts the ZeroBias client, so a visitor without a session is not sent to the login.
// The login's "Download the AuditCrowd Launcher" link opens it. See docs/launcher.md.

import Link from "next/link";
import { Download, HardDrive, History, LogIn, MonitorCheck, ShieldCheck } from "lucide-react";
import { formatSize, RELEASES_URL } from "@/lib/launcher";
import { useLauncherManifest } from "@/lib/useLauncherManifest";
import { useLauncherVersions } from "@/lib/useLauncherVersions";

const muted = { color: "var(--muted, #8b9bbb)", fontSize: 13.5, lineHeight: 1.55 } as const;
const mono = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 11.5, wordBreak: "break-all" } as const;

export default function DownloadPage() {
  const { manifest: m, state } = useLauncherManifest();
  const versions = useLauncherVersions();
  const setup = m?.setup ?? null;
  const signedNote = !m ? null
    : m.signed === "ca" ? `Signed by ${m.signer ?? "AuditCrowd"}.`
    : m.signed === "self-signed" ? "Signed with AuditCrowd's test certificate: Windows may ask you to confirm before it runs."
    : "Not signed yet: Windows SmartScreen asks you to confirm (More info → Run anyway).";

  return (
    <div className="ac-shell">
      <div className="toolbar">
        <div className="ac-topbar">
          <Link href="/download" className="ac-logo">
            <span className="mark"><ShieldCheck /></span>
            <span><b>Audit</b><span className="grad">Crowd</span></span>
          </Link>
          <span className="spacer" />
          <Link href="/" className="btn btn-ghost" style={{ padding: "8px 16px", fontSize: 13 }}>
            <LogIn size={15} /> Sign in
          </Link>
        </div>
      </div>

      <main className="ac-main ac-wrap">
        <header className="ac-head">
          <span className="pill"><span className="dot" /> Windows 10 and 11 · 64-bit</span>
          <h1>Get the AuditCrowd Launcher</h1>
          <p className="sub">
            The launcher is where you apply, learn and work on AuditCrowd. Install it, then sign it in with your
            ZeroBias account: it opens this site in your browser and signs itself in.
          </p>
        </header>

        <section className="ac-grid-cards">
          <div className="card glass col-6">
            <div className="c-head">
              <span className="c-ic"><Download /></span>
              <div>
                <div className="c-title">{setup ? "AuditCrowd Setup" : "AuditCrowd Launcher"}</div>
                <div className="c-sub">
                  {state === "loading" ? "Looking for the latest version…"
                    : m ? `Version ${m.version}${m.published ? ` · ${new Date(m.published).toLocaleDateString()}` : ""}`
                    : "The latest version is on GitHub"}
                </div>
              </div>
            </div>

            {m && setup && (
              <>
                <p style={muted}>
                  Installs the launcher and WAIDE&apos;s node (a small virtual machine) in one go. It may turn on Hyper-V
                  and ask you to restart.
                </p>
                <a className="btn btn-neon" href={setup.url} download>
                  <HardDrive size={16} /> Download AuditCrowd Setup ({formatSize(setup.size)})
                </a>
                <p style={muted}>
                  Only the launcher?{" "}
                  <a href={m.url} download style={{ color: "var(--cyan, #22E0FF)" }}>
                    {m.file} ({formatSize(m.size)})
                  </a>
                </p>
              </>
            )}

            {m && !setup && (
              <a className="btn btn-neon" href={m.url} download>
                <Download size={16} /> Download for Windows ({formatSize(m.size)})
              </a>
            )}

            {state === "none" && (
              <>
                <p style={muted}>We could not read the latest version from here. The releases page has every build.</p>
                <a className="btn btn-neon" href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
                  <Download size={16} /> Open the releases page
                </a>
              </>
            )}

            {m && (
              <div className="kv">
                <div className="kv-row"><span className="k">File</span><span className="v">{setup?.file ?? m.file}</span></div>
                <div className="kv-row"><span className="k">SHA-256</span><span className="v" style={mono}>{setup?.sha256 ?? m.sha256 ?? "—"}</span></div>
                {signedNote && <p style={{ ...muted, fontSize: 12.5 }}>{signedNote}</p>}
              </div>
            )}
          </div>

          <div className="card glass col-6">
            <div className="c-head violet">
              <span className="c-ic"><MonitorCheck /></span>
              <div>
                <div className="c-title">Then sign the launcher in</div>
                <div className="c-sub">With your ZeroBias account, no key to copy</div>
              </div>
            </div>
            <ol style={{ ...muted, paddingLeft: 18, display: "grid", gap: 8 }}>
              <li>Open the launcher and press <b>Sign in with AuditCrowd</b>.</li>
              <li>Your browser opens AuditCrowd. Sign in to ZeroBias if it asks.</li>
              <li>Press <b>Authorize the launcher</b>. The launcher gets its own key, listed under your ZeroBias API keys,
                and signs itself in.</li>
            </ol>
            <p style={muted}>Already signed in here? Open AuditCrowd and press <b>Open the launcher</b>.</p>
            <Link href="/" className="btn btn-ghost"><LogIn size={16} /> Sign in to AuditCrowd</Link>
          </div>

          {versions.length > 0 && (
            <div className="card glass col-12">
              <div className="c-head">
                <span className="c-ic"><History /></span>
                <div>
                  <div className="c-title">All launcher versions</div>
                  <div className="c-sub">Installing one replaces the version you have</div>
                </div>
              </div>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {versions.map((v) => (
                  <li key={v.version} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "14px 0", borderTop: "1px solid var(--line, rgba(255,255,255,.1))" }}>
                    <div style={{ flex: "1 1 300px", minWidth: 0 }}>
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
                        <b>AuditCrowd Launcher {v.version}</b>
                        {v.version === m?.version && <span className="pill">Latest</span>}
                        {v.prerelease && <span className="pill">Preview</span>}
                      </div>
                      <div style={muted}>
                        {v.published && `${new Date(v.published).toLocaleDateString()} · `}{formatSize(v.size)} ·{" "}
                        <a href={v.page} target="_blank" rel="noopener noreferrer" style={{ color: "var(--cyan, #22E0FF)" }}>Release notes</a>
                      </div>
                      {v.sha256 && <div style={{ ...muted, ...mono }}>SHA-256 {v.sha256}</div>}
                    </div>
                    <a className="btn btn-ghost" href={v.url} download aria-label={`Download AuditCrowd Launcher ${v.version}`}>
                      <Download size={16} /> Download
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
