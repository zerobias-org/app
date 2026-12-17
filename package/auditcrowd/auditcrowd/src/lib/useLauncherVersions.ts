"use client";

import { useEffect, useState } from "react";
import { readVersions, RELEASES_API_URL, type LauncherVersion } from "./launcher";

/** Every launcher version on offer, newest first; empty while loading or when GitHub does not answer. */
export function useLauncherVersions(): LauncherVersion[] {
  const [versions, setVersions] = useState<LauncherVersion[]>([]);
  useEffect(() => {
    let live = true;
    fetch(RELEASES_API_URL)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((body: unknown) => { if (live) setVersions(readVersions(body)); })
      .catch(() => { /* The latest version above does not depend on this list. */ });
    return () => { live = false; };
  }, []);
  return versions;
}
