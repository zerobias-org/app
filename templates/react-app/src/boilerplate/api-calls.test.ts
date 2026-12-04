import { describe, expect, it, vi } from "vitest";
import type { ZerobiasClientApi } from "@zerobias-com/zerobias-client";
import { CALLS, show, showError } from "./api-calls";

const call = (id: string) => CALLS.find((c) => c.id === id)!;

describe("show", () => {
  it("prints SDK values (classes with their own toString) as strings", () => {
    const id = { toString: () => "u-1" };
    expect(show({ id, name: "Ada" })).toContain('"id": "u-1"');
  });
});

describe("showError", () => {
  it("gives the status, key and message", () => {
    expect(showError({ statusCode: 404, key: "err.no.such.object", message: "No such Boundary" }))
      .toBe("HTTP 404 · err.no.such.object · No such Boundary");
  });
});

describe("CALLS", () => {
  const boundary = { id: { toString: () => "b-1" }, name: "HQ" };
  const getBoundary = vi.fn().mockResolvedValue(boundary);
  const toUUID = vi.fn((id: string) => ({ toString: () => id }));
  const api = {
    toUUID,
    platformClient: {
      getBoundaryApi: () => ({ listBoundaries: vi.fn().mockResolvedValue({ items: [boundary] }), getBoundary }),
    },
  } as unknown as ZerobiasClientApi;

  it("gets the boundary the list found, by id", async () => {
    const state = { firstBoundaryId: null as string | null };
    await call("list-boundaries").run(api, state);
    expect(state.firstBoundaryId).toBe("b-1");
    await expect(call("get-boundary").run(api, state)).resolves.toBe(boundary);
    expect(toUUID).toHaveBeenCalledWith("b-1");
  });

  it("asks for the list first when there is no boundary yet", async () => {
    await expect(call("get-boundary").run(api, { firstBoundaryId: null })).rejects.toThrow(/run "A list/);
  });
});
