import type { ZerobiasClientApi } from '@zerobias-com/zerobias-client';
import type { OrgMemberExtended } from '@zerobias-com/hydra-sdk';

/** The principal types a review covers: people, and the machine identities that act like them. */
export const REVIEWED_TYPES = ['USER', 'SERVICE_ACCOUNT', 'API_KEY'] as const;
export type MemberType = (typeof REVIEWED_TYPES)[number];

export const TYPE_LABELS: Record<string, string | undefined> = {
  USER: 'User',
  SERVICE_ACCOUNT: 'Service account',
  API_KEY: 'API key',
};

/** An org member as the pages use it: plain strings, read once from the SDK's classes. */
export interface MemberRow {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  type: string;
  status: string;
  enabled: boolean;
  created: Date | null;
  groups: string[];
  roles: string[];
  /** The groups and roles as one line each, for tooltips. */
  groupsText: string;
  rolesText: string;
}

export function toMember(m: OrgMemberExtended): MemberRow {
  const p = m.member as unknown as Record<string, unknown>;
  const emails = (p['emails'] as unknown[] | undefined)?.map(String) ?? [];
  const created = p['created'] ? new Date(String(p['created'])) : null;
  const groups = (m.groups ?? []).map((g) => g.name);
  const roles = (m.roles ?? []).map((r) => r.name);
  return {
    id: String(p['id']),
    name: String(p['name'] ?? ''),
    email: p['email'] ? String(p['email']) : (emails[0] ?? ''),
    avatarUrl: p['avatarUrl'] ? String(p['avatarUrl']) : null,
    type: String(p['type'] ?? ''),
    status: String(p['status'] ?? ''),
    enabled: p['enabled'] !== false,
    created: created && !Number.isNaN(created.getTime()) ? created : null,
    groups,
    roles,
    groupsText: groups.join(', '),
    rolesText: roles.join(', '),
  };
}

const PAGE_SIZE = 100;
const MAX_PAGES = 30;

/** One page of the org's members, as the review table asks for it. */
export async function searchMembers(
  api: ZerobiasClientApi, orgId: string, search: string | undefined, pageNumber: number, pageSize: number,
): Promise<{ items: MemberRow[]; count: number }> {
  const result = await api.hydraClient.getOrgApi().searchOrgMembers(
    api.toUUID(orgId),
    { search: search || undefined, types: [...REVIEWED_TYPES] } as never,
    pageNumber,
    pageSize,
  );
  const items = result.items.map(toMember);
  return { items, count: result.count ?? items.length };
}

/** Every member the review covers (up to 3,000), for the summary and the export. */
export async function loadAllMembers(api: ZerobiasClientApi, orgId: string): Promise<MemberRow[]> {
  const rows: MemberRow[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { items } = await searchMembers(api, orgId, undefined, page, PAGE_SIZE);
    rows.push(...items);
    if (items.length < PAGE_SIZE) break;
  }
  return rows;
}
