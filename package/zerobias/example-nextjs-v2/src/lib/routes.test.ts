import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ROUTES } from "./routes";
import { NAV_ITEMS } from "./nav";
import { DEMOS } from "./demos";

const APP_DIR = path.resolve(__dirname, "../app");

/** Every page folder under src/app, as a route path ("" for the root). */
function pagePaths(dir = APP_DIR, prefix = ""): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name === "page.tsx") out.push(prefix);
    if (entry.isDirectory()) out.push(...pagePaths(path.join(dir, entry.name), prefix ? `${prefix}/${entry.name}` : entry.name));
  }
  return out;
}

describe("routes", () => {
  const listed = ROUTES.map((r) => r.path);

  it("lists every page folder", () => {
    expect([...pagePaths()].sort()).toEqual([...listed].sort());
  });

  it("has nav items only for listed routes", () => {
    for (const item of NAV_ITEMS) {
      expect(listed, item.path).toContain(item.path.replace(/^\//, ""));
    }
  });

  it("has unique nav paths", () => {
    const paths = NAV_ITEMS.map((i) => i.path);
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe("nav", () => {
  it("is Home, then one item per demo in the registry's order", () => {
    const demos = DEMOS.map(({ href, label, icon }) => ({ label, path: href, icon }));
    expect(NAV_ITEMS).toEqual([{ label: "Home", path: "/home", icon: "home" }, ...demos]);
  });

  it("declares the task drawer's query param, so the portal can open a task in it", () => {
    // gen:nav writes it into the resource_map as <app>/tasks?selectedTask={{taskId}}.
    expect(ROUTES.find((r) => r.path === "tasks")).toMatchObject({ resourceQuery: { selectedTask: "task" } });
  });
});
