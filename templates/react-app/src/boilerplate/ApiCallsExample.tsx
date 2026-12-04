"use client";

import { useRef, useState } from "react";
import type { ZerobiasClientApi } from "@zerobias-com/zerobias-client";
import { useSession } from "@/context/session-context";
import { CALLS, show, showError, type ExampleCall } from "./api-calls";

type CallResult = { ok: boolean; ms: number; text: string };

/** Run one call and time it: the response (or the error) as text. */
async function timed(call: ExampleCall, api: ZerobiasClientApi, state: { firstBoundaryId: string | null }): Promise<CallResult> {
  const started = performance.now();
  try {
    const value = await call.run(api, state);
    return { ok: true, ms: Math.round(performance.now() - started), text: show(value) };
  } catch (err) {
    return { ok: false, ms: Math.round(performance.now() - started), text: showError(err) };
  }
}

/**
 * API calls: how a page talks to the platform. Every call goes through `useSession().api`, the client the app booted
 * (the session, the org, the SDKs). Each card shows the code and runs it live against your org.
 */
export function ApiCallsExample() {
  const { api } = useSession();
  const [running, setRunning] = useState<Record<string, boolean>>({});
  const [results, setResults] = useState<Record<string, CallResult>>({});
  const state = useRef<{ firstBoundaryId: string | null }>({ firstBoundaryId: null });

  async function run(call: ExampleCall) {
    if (!api) {
      setResults((r) => ({ ...r, [call.id]: { ok: false, ms: 0, text: "The session is not ready yet." } }));
      return;
    }
    setRunning((r) => ({ ...r, [call.id]: true }));
    const result = await timed(call, api, state.current);
    setResults((r) => ({ ...r, [call.id]: result }));
    setRunning((r) => ({ ...r, [call.id]: false }));
  }

  return (
    <div className="page">
      <div className="doc">
        <h1>API calls</h1>
        <p className="lead">
          Every page reaches the platform through <code>useSession().api</code>: one client, already signed in and in
          your org. Each card shows a call and runs it live.
        </p>
        <details data-testid="api-calls-basics">
          <summary>The basics</summary>
          <ul>
            <li><b>Get the client:</b> <code>const {"{ api }"} = useSession();</code> (undefined until the session is ready).</li>
            <li><b>Pick a service client</b>, then an API: <code>api.danaClient</code> (users, orgs), <code>api.platformClient</code>
              (boundaries, objects, alerts), <code>api.portalClient</code> (products, standards), <code>api.hubClient</code>
              (nodes, connections) and more.</li>
            <li><b>Every call returns a Promise.</b> Lists return <code>PagedResults</code>: <code>items</code>,
              <code>count</code>, <code>pageNumber</code>, <code>pageSize</code>. Pages start at 1. A <code>count</code> of
              -1 means the server didn&apos;t count: keep asking for the next page until one comes back short.</li>
            <li><b>Ids are UUID objects</b> in the SDK: keep them as strings in your components and convert at the call,
              <code>api.toUUID(id)</code>. Turn them back with <code>id.toString()</code>.</li>
            <li><b>The org is implicit:</b> calls run in the user&apos;s current org (the account menu switches it).</li>
            <li><b>Moving around:</b> <code>useSession().nav</code> opens a route here, another app
              (<code>nav.navigate(path, {"{ crossApp }"})</code>) or a resource (<code>nav.navigateToResource(id)</code>), in the
              portal or on its own.</li>
          </ul>
          <p>The source is <code>src/boilerplate/ApiCallsExample.tsx</code> and <code>src/boilerplate/api-calls.ts</code>.</p>
        </details>

        {CALLS.map((call) => {
          const result = results[call.id];
          return (
            <section key={call.id} className="call" data-testid={`api-call-${call.id}`}>
              <header>
                <div>
                  <h2>{call.title}</h2>
                  <p className="why">{call.why}</p>
                </div>
                <button className="btn-stroked" type="button" onClick={() => void run(call)} disabled={running[call.id]}
                  data-testid={`api-call-run-${call.id}`}>
                  <span className="material-symbols-outlined" aria-hidden>play_arrow</span>Run
                </button>
              </header>
              <pre><code>{call.code}</code></pre>
              {running[call.id] ? (
                <p className="status">Running…</p>
              ) : result ? (
                <>
                  <p className={`status${result.ok ? "" : " error"}`} data-testid={`api-call-status-${call.id}`}>
                    {result.ok ? "OK" : "Failed"} · {result.ms} ms
                  </p>
                  <pre className="result" data-testid={`api-call-result-${call.id}`}>{result.text}</pre>
                </>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
