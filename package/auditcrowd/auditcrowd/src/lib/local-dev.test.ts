import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ isLocalDev: true, apiKey: "" as string | undefined, devApiOrigin: "https://qa.zerobias.com" }));
vi.mock("./env", () => ({ env }));
import { localDevAuthorization, localDevProblem, saveLocalDevSession } from "./local-dev";

function storage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
/** A new tab shares localStorage and starts with an empty sessionStorage. */
const newTab = () => vi.stubGlobal("window", { localStorage: window.localStorage, sessionStorage: storage() });

describe("local dev credential", () => {
  beforeEach(() => {
    Object.assign(env, { isLocalDev: true, apiKey: "" });
    vi.stubGlobal("window", { localStorage: storage(), sessionStorage: storage() });
  });

  it("takes a dana-session-id put in the tab, and keeps it for new tabs once ZeroBias accepts it", async () => {
    window.sessionStorage.setItem("dana-session-id", "session-123");
    const fetch = vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => ({ ok: true, status: 200 }));
    vi.stubGlobal("fetch", fetch);
    expect(await localDevProblem()).toBeNull();
    expect(fetch.mock.calls[0][1]).toEqual({ headers: { Authorization: "Session session-123" } });
    newTab();
    expect(localDevAuthorization()).toBe("Session session-123");
  });

  it("forgets a refused session and says which environment refused it", async () => {
    saveLocalDevSession("Session session-123");
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 401 }));
    expect(await localDevProblem()).toContain("qa.zerobias.com");
    expect(localDevAuthorization()).toBeNull();
  });

  it("uses the API key, unless a session was pasted", () => {
    env.apiKey = "key";
    window.sessionStorage.setItem("dana-session-id", "stored-by-the-client");
    expect(localDevAuthorization()).toBe("APIKey key");
    saveLocalDevSession("session-123");
    expect(localDevAuthorization()).toBe("Session session-123");
  });

  it("does nothing when deployed", async () => {
    env.isLocalDev = false;
    expect(saveLocalDevSession("session-123")).toBe(false);
    window.sessionStorage.setItem("dana-session-id", "session-123");
    expect(localDevAuthorization()).toBeNull();
    expect(await localDevProblem()).toBeNull();
  });
});
