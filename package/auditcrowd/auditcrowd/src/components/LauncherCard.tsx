"use client";

import Link from "next/link";
import { Download, MonitorCheck } from "lucide-react";
import { LAUNCHER_CONNECT_URL } from "@/lib/launcher";
import { useLauncherManifest } from "@/lib/useLauncherManifest";

/**
 * The launcher on the home page: open it (it then signs in with this session through
 * /launcher/connect) or download the latest build.
 */
export function LauncherCard() {
  const { manifest } = useLauncherManifest();
  return (
    <div className="card glass col-12">
      <div className="c-head violet">
        <span className="c-ic"><MonitorCheck /></span>
        <div>
          <div className="c-title">AuditCrowd Launcher</div>
          <div className="c-sub">
            {manifest ? `Latest version ${manifest.version} · ` : ""}Apply, learn and work from your desktop
          </div>
        </div>
      </div>
      <p style={{ color: "var(--muted, #8b9bbb)", fontSize: 13.5, lineHeight: 1.55 }}>
        Open the launcher and it signs in with this ZeroBias session: you approve it here, once per computer.
      </p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <a className="btn btn-neon" href={LAUNCHER_CONNECT_URL}><MonitorCheck size={16} /> Open the launcher</a>
        <Link className="btn btn-ghost" href="/download"><Download size={16} /> Download</Link>
      </div>
    </div>
  );
}
