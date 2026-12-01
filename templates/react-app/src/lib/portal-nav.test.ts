import { describe, expect, it } from "vitest";
import { appRoute, originOf, portalRoute } from "./portal-nav";

describe("portalRoute", () => {
  it("gives one leading slash", () => {
    expect(portalRoute("reports/archived")).toBe("/reports/archived");
    expect(portalRoute("//reports")).toBe("/reports");
    expect(portalRoute("")).toBe("/");
  });

  it("decodes a fully encoded pathname", () => {
    expect(portalRoute("reports%2Farchived%3Fid%3D1")).toBe("/reports/archived?id=1");
  });
});

describe("appRoute", () => {
  it("drops the trailing slash Next adds, except on the root", () => {
    expect(appRoute("/reports/")).toBe("/reports");
    expect(appRoute("/")).toBe("/");
  });
});

describe("originOf", () => {
  it("drops the path and trailing slash, as MessageEvent.origin does", () => {
    expect(originOf("http://localhost:3000/")).toBe("http://localhost:3000");
    expect(originOf("https://ci.zerobias.com/app-template/")).toBe("https://ci.zerobias.com");
  });
});
