import { Pipe, type PipeTransform } from '@angular/core';
import { ProjectType, type ProjectTypeDef } from '@zerobias-com/platform-sdk';

/**
 * A project's type is an SDK enum (`ProjectType`, an `EnumValue`: standard, program, phase,
 * assessment, …), not a record with a name. This turns one into a readable label from its string
 * value — `coordination_program` → "Coordination Program", `rfp` → "RFP". Accepts a plain string
 * too, in case a value arrives undeserialized.
 */
export function projectTypeLabel(type: ProjectTypeDef | string | null | undefined): string {
  if (!type) return '';
  const value = String(type);
  if (ProjectType.Rfp.eq(value)) return 'RFP';
  return value
    .split(/[_-]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/** Every project type as a select option ({ value, label }), built once — no per-render call. */
export const PROJECT_TYPE_OPTIONS: readonly { value: string; label: string }[] = ProjectType.values.map(
  (t) => ({ value: String(t), label: projectTypeLabel(t) }),
);

/** `{{ project.projectType | projectTypeLabel }}` — the label above, as a pure pipe for templates. */
@Pipe({ name: 'projectTypeLabel' })
export class ProjectTypeLabelPipe implements PipeTransform {
  transform(type: ProjectTypeDef | string | null | undefined): string {
    return projectTypeLabel(type);
  }
}
