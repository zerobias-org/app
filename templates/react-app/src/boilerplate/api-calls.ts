import type { ZerobiasClientApi } from "@zerobias-com/zerobias-client";

/** One worked call: what it shows, the code, and how to run it live. */
export type ExampleCall = {
  id: string;
  title: string;
  why: string;
  code: string;
  run: (api: ZerobiasClientApi, state: { firstBoundaryId: string | null }) => Promise<unknown>;
};

const MAX_RESULT_CHARS = 4000;

/** An id that exists nowhere, to show what a failed call looks like. */
export const MISSING_ID = "00000000-0000-4000-8000-000000000000";

/**
 * A response as text. SDK values (UUID, URL, DateTime, enum values) are classes with their own toString(), which
 * JSON.stringify would print as `{}`: print them as their string form.
 */
export function show(value: unknown): string {
  const text = JSON.stringify(
    value,
    (_key, v) => (v && typeof v === "object" && !Array.isArray(v) && v.toString !== Object.prototype.toString ? String(v) : v),
    2,
  ) ?? String(value);
  return text.length > MAX_RESULT_CHARS ? `${text.slice(0, MAX_RESULT_CHARS)}\n… (${text.length} characters)` : text;
}

/** An error as the platform reports it: the HTTP status, the error key and the message. */
export function showError(err: unknown): string {
  const e = err as { statusCode?: number; status?: number; message?: string; key?: string };
  const status = e?.statusCode ?? e?.status;
  return [status ? `HTTP ${status}` : null, e?.key, e?.message ?? String(err)].filter(Boolean).join(" · ");
}

export const CALLS: ExampleCall[] = [
  {
    id: "who-am-i",
    title: "Who am I",
    why: "The signed-in user. The session already has it as useSession().user; this is the call behind it.",
    code: "const me = await api.danaClient.getMeApi().whoAmI();",
    run: (api) => api.danaClient.getMeApi().whoAmI(),
  },
  {
    id: "list-orgs",
    title: "A paged list: your orgs",
    why: "Lists take (pageNumber, pageSize) and return PagedResults. Pages start at 1. This one returns all your orgs at "
      + "once and fails if pageSize is smaller than that, so ask for plenty (the org switcher uses 50).",
    code: "const page = await api.danaClient.getOrgApi().listOrgs(1, 50);\n// page.items, page.count, page.pageNumber, page.pageSize",
    run: (api) => api.danaClient.getOrgApi().listOrgs(1, 50),
  },
  {
    id: "list-boundaries",
    title: "A list in your org: boundaries",
    why: "Platform data is per org: this lists the current org's boundaries (switch org in the account menu).",
    code: "const page = await api.platformClient.getBoundaryApi().listBoundaries(1, 5);\nconst names = page.items.map((b) => b.name);",
    run: async (api, state) => {
      const page = await api.platformClient.getBoundaryApi().listBoundaries(1, 5);
      state.firstBoundaryId = page.items[0]?.id?.toString() ?? null;
      return page;
    },
  },
  {
    id: "get-boundary",
    title: "Get one by id",
    why: "Ids are strings in your components; convert at the call with api.toUUID(). Run the list above first.",
    code: "const boundaryId: string = '…';   // e.g. from the URL\nconst boundary = await api.platformClient.getBoundaryApi().getBoundary(api.toUUID(boundaryId));",
    run: (api, state) => state.firstBoundaryId
      ? api.platformClient.getBoundaryApi().getBoundary(api.toUUID(state.firstBoundaryId))
      : Promise.reject(new Error('No boundary yet: run "A list in your org: boundaries" first (or this org has none).')),
  },
  {
    id: "error",
    title: "When a call fails",
    why: "Calls reject with the platform error: catch it, and read its status and message.",
    code: `try {\n  await api.platformClient.getBoundaryApi().getBoundary(api.toUUID('${MISSING_ID}'));\n} catch (err) {\n  // err.statusCode (e.g. 404), err.message\n}`,
    run: (api) => api.platformClient.getBoundaryApi().getBoundary(api.toUUID(MISSING_ID)),
  },
];
