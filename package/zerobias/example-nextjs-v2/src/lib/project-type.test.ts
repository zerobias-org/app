import { describe, expect, it } from "vitest";
import { ProjectType } from "@zerobias-com/portal-sdk";
import { ProjectType as PlatformProjectType } from "@zerobias-com/platform-sdk";
import { PROJECT_TYPES, pickProjectType, projectTypeLabel } from "./project-type";

describe("projectTypeLabel", () => {
  it("splits the enum's key into words", () => {
    expect(projectTypeLabel(ProjectType.Standard)).toBe("Standard");
    expect(projectTypeLabel(ProjectType.CoordinationProgram)).toBe("Coordination Program");
    expect(projectTypeLabel(ProjectType.ProductManagement)).toBe("Product Management");
    expect(projectTypeLabel(ProjectType.Rfp)).toBe("RFP");
  });

  it("takes the wire value or key when the response wasn't turned into the enum", () => {
    expect(projectTypeLabel("coordination_program")).toBe("Coordination Program");
    expect(projectTypeLabel("Phase")).toBe("Phase");
  });

  it("gives nothing for no type, and an unknown one as it is", () => {
    expect(projectTypeLabel(undefined)).toBe("");
    expect(projectTypeLabel(null)).toBe("");
    expect(projectTypeLabel("")).toBe("");
    expect(projectTypeLabel("something_new")).toBe("something_new");
  });

  it("has a label for every type", () => {
    expect(PROJECT_TYPES).toHaveLength(11);
    for (const t of PROJECT_TYPES) expect(projectTypeLabel(t)).not.toBe("");
  });
});

describe("pickProjectType", () => {
  it("finds the type a select names by its wire value, the same EnumValue in either SDK", () => {
    expect(pickProjectType("assessment").eq(ProjectType.Assessment)).toBe(true);
    expect(pickProjectType("assessment").eq(PlatformProjectType.Assessment)).toBe(true);
  });

  it("falls back to Standard", () => {
    expect(pickProjectType("nope").eq(ProjectType.Standard)).toBe(true);
  });
});
