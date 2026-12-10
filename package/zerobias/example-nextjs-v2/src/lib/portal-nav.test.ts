import { describe, expect, it } from "vitest";
import { appRoute, normalRoute, originOf, portalPath, portalRoute, routeWithQuery } from "./portal-nav";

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

describe("query strings", () => {
  it("keeps the portal's query on the route", () => {
    expect(portalRoute("/items/detail?id=1")).toBe("/items/detail?id=1");
    expect(portalRoute("items/detail?id=1&tab=members")).toBe("/items/detail?id=1&tab=members");
  });

  it("reports the route with its query, prefixed with the app name", () => {
    expect(portalPath("my-app", "/items/detail/", "id=1")).toBe("/my-app/items/detail?id=1");
    expect(portalPath("my-app", "/items/detail", "?id=1")).toBe("/my-app/items/detail?id=1");
    expect(portalPath("my-app", "/items/", "")).toBe("/my-app/items");
    expect(portalPath("my-app", "/", "")).toBe("/my-app/");
  });

  it("writes a route and query one way, so the portal's route matches the one the app lands on", () => {
    expect(routeWithQuery("/items/detail/", "id=1")).toBe("/items/detail?id=1");
    expect(routeWithQuery("/items/", "?")).toBe("/items");
    expect(normalRoute("/items/detail/?id=1")).toBe(routeWithQuery("/items/detail/", "id=1"));
    expect(normalRoute("/items/")).toBe("/items");
    expect(normalRoute(portalRoute("items%2Fdetail%3Fid%3D1"))).toBe("/items/detail?id=1");
  });
});
