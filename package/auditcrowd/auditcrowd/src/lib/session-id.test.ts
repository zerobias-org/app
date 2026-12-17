import { describe, expect, it } from "vitest";
import { readSessionId } from "./session-id";

describe("readSessionId", () => {
  it("reads a JSON string or a bare id", () => {
    expect(readSessionId('"3f2a-session-id"')).toBe("3f2a-session-id");
    expect(readSessionId("3f2a-session-id\n")).toBe("3f2a-session-id");
  });

  it("refuses anything else, such as an HTML page", () => {
    expect(readSessionId("<!doctype html><html></html>")).toBeNull();
    expect(readSessionId('{"id":"3f2a-session-id"}')).toBeNull();
    expect(readSessionId("")).toBeNull();
  });
});
