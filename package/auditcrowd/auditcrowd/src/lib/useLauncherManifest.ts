"use client";

import { useEffect, useState } from "react";
import { MANIFEST_URL, readManifest, type Manifest } from "./launcher";

/** The latest launcher, read from its manifest when the page opens (no session needed). */
export function useLauncherManifest(): { manifest: Manifest | null; state: "loading" | "ok" | "none" } {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "none">("loading");
  useEffect(() => {
    let live = true;
    fetch(MANIFEST_URL, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((body: unknown) => {
        if (!live) return;
        const m = readManifest(body);
        setManifest(m);
        setState(m ? "ok" : "none");
      })
      .catch(() => live && setState("none"));
    return () => { live = false; };
  }, []);
  return { manifest, state };
}
