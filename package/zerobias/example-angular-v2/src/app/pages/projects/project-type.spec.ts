import { ProjectType } from '@zerobias-com/platform-sdk';

import { PROJECT_TYPE_OPTIONS, projectTypeLabel } from './project-type';

describe('projectTypeLabel', () => {
  it('turns the enum value into a readable label', () => {
    expect(projectTypeLabel(ProjectType.Standard)).toBe('Standard');
    expect(projectTypeLabel(ProjectType.CoordinationProgram)).toBe('Coordination Program');
    expect(projectTypeLabel(ProjectType.ProductManagement)).toBe('Product Management');
    expect(projectTypeLabel(ProjectType.Rfp)).toBe('RFP');
  });

  it('accepts a plain string value and treats a missing type as empty', () => {
    expect(projectTypeLabel('phase')).toBe('Phase');
    expect(projectTypeLabel(undefined)).toBe('');
  });
});

describe('PROJECT_TYPE_OPTIONS', () => {
  it('offers every ProjectType, valued by its enum string', () => {
    expect(PROJECT_TYPE_OPTIONS.map((o) => o.value)).toEqual(ProjectType.values.map(String));
  });
});
