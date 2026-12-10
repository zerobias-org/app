import { ProjectType, type ProjectTypeDef } from "@zerobias-com/portal-sdk";
import type { EnumValue } from "@zerobias-org/types-core-js";

/**
 * A project's type is an enum (`ProjectType` in portal-sdk / platform-sdk: Standard, Program, Phase, Assessment, …), an
 * `EnumValue`, not a record with a name. These turn it into a label for the UI and the list a form picks from.
 */

/** Every project type, in the SDK's order (the form's choices). */
export const PROJECT_TYPES: readonly EnumValue[] = ProjectType.values;

/** Keys whose words aren't just the split-up key. */
const LABELS: Record<string, string> = { Rfp: "RFP" };

/**
 * A readable label: `ProjectType.CoordinationProgram` → "Coordination Program", `ProjectType.Rfp` → "RFP". Takes the
 * enum, or its key or wire value (`"coordination_program"`) when a response wasn't turned into one; "" for none, and an
 * unknown string as it is.
 */
export function projectTypeLabel(type: ProjectTypeDef | EnumValue | string | null | undefined): string {
  // ProjectTypeDef is typed as any member of the ProjectType object (its `values` and `from` too); a field holds one
  // EnumValue.
  if (type === null || type === undefined || type === "" || typeof type === "function" || Array.isArray(type)) return "";
  let value: EnumValue;
  try {
    value = typeof type === "string" ? ProjectType.from(type) : type;
  } catch {
    return String(type);
  }
  const key = String(value.key);
  return LABELS[key] ?? key.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
}

/** The type a form's select names (its option value is the enum's wire value). */
export function pickProjectType(selected: string): EnumValue {
  return PROJECT_TYPES.find((t) => String(t) === selected) ?? ProjectType.Standard;
}
