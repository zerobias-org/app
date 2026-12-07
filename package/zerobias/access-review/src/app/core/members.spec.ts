import { toMember } from './members';

describe('toMember', () => {
  it('reads a member, its groups and roles into a row', () => {
    const row = toMember({
      member: { id: { toString: () => 'u1' }, name: 'Ada', emails: ['ada@example.com'], type: { toString: () => 'USER' },
        status: { toString: () => 'active' }, enabled: false, created: '2026-01-02T00:00:00Z' },
      groups: [{ name: 'Admins' }, { name: 'Eng' }], roles: [{ name: 'Org admin' }],
    } as never);
    expect(row).toMatchObject({ id: 'u1', name: 'Ada', email: 'ada@example.com', type: 'USER', enabled: false,
      groups: ['Admins', 'Eng'], groupsText: 'Admins, Eng', roles: ['Org admin'] });
    expect(row.created?.getUTCFullYear()).toBe(2026);
  });
});
