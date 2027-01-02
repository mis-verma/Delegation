import type { AssignableUser, ImportPerson } from '../../api/users';

export const userLabel = (u: Pick<AssignableUser, 'firstName' | 'lastName'>) => `${u.firstName} ${u.lastName ?? ''}`.trim();

/** The line under a name in a list: their designation first, then whatever else tells them apart. "Accounts" in "Accounts · Solan" is said once. */
export const underName = (...parts: (string | null | undefined | false)[]): string | undefined =>
  parts.filter((part, i) => part && !parts.some((later, j) => j > i && later && (later === part || later.startsWith(`${part} · `)))).join(' · ') || undefined;

/** Whether every word typed is in the person's name, occupation, department or the start of their email, in any order. */
export const personMatches = (u: AssignableUser, departmentName: string | undefined, needle: string): boolean => {
  const text = [userLabel(u), u.occupation, departmentName, u.email.split('@')[0]].filter(Boolean).join('\n').toLowerCase();
  return needle.toLowerCase().split(/\s+/).every((word) => text.includes(word));
};

export interface PeopleGroup {
  id: string | null;
  name: string;
  users: AssignableUser[];
}

export const groupByDepartment = (users: readonly AssignableUser[], departments: readonly { id: string; name: string }[]): PeopleGroup[] => {
  const byId = new Map<string, PeopleGroup>(departments.map((d) => [d.id, { id: d.id, name: d.name, users: [] }]));
  const unplaced: PeopleGroup = { id: null, name: 'No department', users: [] };
  for (const u of users) ((u.departmentId && byId.get(u.departmentId)) || unplaced).users.push(u);
  return [...[...byId.values()].sort((a, b) => a.name.localeCompare(b.name)), unplaced].filter((group) => group.users.length > 0);
};

const NO_OCCUPATION = 'No occupation';

/** Everyone who does the same work, whichever department or store they are in. */
export const groupByOccupation = (users: readonly AssignableUser[]): PeopleGroup[] => {
  const byName = new Map<string, PeopleGroup>();
  const without: PeopleGroup = { id: null, name: NO_OCCUPATION, users: [] };
  for (const u of users) {
    if (!u.occupation) { without.users.push(u); continue; }
    const id = u.occupation.toLowerCase();
    const group = byName.get(id);
    if (group) group.users.push(u);
    else byName.set(id, { id, name: u.occupation, users: [u] });
  }
  return [...[...byName.values()].sort((a, b) => a.name.localeCompare(b.name)), without].filter((group) => group.users.length > 0);
};

/** Ids of the people whose name someone else here has too: they need their email beside it. */
export const sharedNameIds = (users: readonly AssignableUser[]): ReadonlySet<string> => {
  const byName = new Map<string, string[]>();
  for (const u of users) {
    const name = userLabel(u).toLowerCase();
    const ids = byName.get(name);
    if (ids) ids.push(u.id);
    else byName.set(name, [u.id]);
  }
  return new Set([...byName.values()].filter((ids) => ids.length > 1).flat());
};

export interface PersonOption {
  value: string;
  label: string;
  hint?: string;
  pickedLabel?: string;
}

/** Rows for a dropdown that picks one person: their designation under the name, and their email too when the name is shared. */
export const personOptions = (users: readonly AssignableUser[]): PersonOption[] => {
  const sharedNames = sharedNameIds(users);
  return users.map((u) => ({ value: u.id, label: userLabel(u) || u.email, hint: underName(u.occupation, sharedNames.has(u.id) && u.email) }));
};

/** The same rows for a sheet being imported, where the email also stays beside the picked name to check the match by. */
export const importPersonOptions = (people: readonly ImportPerson[]): PersonOption[] =>
  people.map((p) => ({ value: p.id, label: p.name || p.email, hint: underName(p.occupation, p.name && p.email), pickedLabel: p.name ? `${p.name} (${p.email})` : p.email }));
