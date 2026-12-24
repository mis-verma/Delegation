import type { AssignableUser } from '../../api/users';
import type { Department } from '../../api/departments';

export interface MatchChoice {
  id: string;
  label: string;
  hint: string;
}

const NAME_NOISE = /\b(assign|to|for)\b/gi;
const DEPARTMENT_NOISE = /\b(department|dept|team)\b/gi;

export const personName = (u: Pick<AssignableUser, 'firstName' | 'lastName'>) => `${u.firstName} ${u.lastName ?? ''}`.trim();

export const levenshteinDistance = (a: string, b: string): number => {
  const rows: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) rows[i][0] = i;
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = a[i - 1] === b[j - 1]
        ? rows[i - 1][j - 1]
        : 1 + Math.min(rows[i - 1][j - 1], rows[i - 1][j], rows[i][j - 1]);
    }
  }
  return rows[a.length][b.length];
};

const isCloseName = (a: string, b: string): boolean => {
  if (a === b) return true;
  const maxDistance = b.length <= 4 ? 0 : b.length <= 7 ? 1 : 2;
  return levenshteinDistance(a, b) <= maxDistance;
};

const wordsOf = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}@._-]+/u).filter(Boolean);

/** Everyone the closest kind of match finds. One is an answer; several must be asked about, never guessed. */
const closest = <T>(items: readonly T[], tests: readonly ((item: T) => boolean)[]): T[] => {
  for (const test of tests) {
    const found = items.filter(test);
    if (found.length) return found;
  }
  return [];
};

export const matchPeople = (query: string, users: readonly AssignableUser[], departments: readonly Department[]): AssignableUser[] => {
  const wanted = query.replace(NAME_NOISE, '').trim().toLowerCase();
  if (!wanted) return [];
  const words = wordsOf(wanted);
  const departmentName = new Map(departments.map((d) => [d.id, d.name]));
  return closest(users, [
    (u) => personName(u).toLowerCase() === wanted || u.email.toLowerCase() === wanted,
    (u) => personName(u).toLowerCase().includes(wanted),
    (u) => {
      const about = `${personName(u)} ${u.email} ${(u.departmentId && departmentName.get(u.departmentId)) ?? ''}`.toLowerCase();
      return words.every((w) => about.includes(w));
    },
    (u) => words.some((w) => isCloseName(w, u.firstName.toLowerCase())),
  ]);
};

/** People whose first name appears anywhere in a sentence. */
export const mentionedPeople = (text: string, users: readonly AssignableUser[]): AssignableUser[] => {
  const words = wordsOf(text);
  return closest(users, [
    (u) => words.includes(u.firstName.toLowerCase()),
    (u) => words.some((w) => isCloseName(w, u.firstName.toLowerCase())),
  ]);
};

export const matchDepartments = (query: string, departments: readonly Department[]): Department[] => {
  const words = wordsOf(query.replace(DEPARTMENT_NOISE, ''));
  if (!words.length) return [];
  const wanted = words.join(' ');
  return closest(departments, [
    (d) => wordsOf(d.name).join(' ') === wanted,
    (d) => wordsOf(d.shortName).join(' ') === wanted,
    (d) => words.every((w) => d.name.toLowerCase().includes(w)),
  ]);
};

export const personChoices = (people: readonly AssignableUser[], departments: readonly Department[]): MatchChoice[] => {
  const departmentName = new Map(departments.map((d) => [d.id, d.name]));
  return people.map((u) => ({
    id: u.id,
    label: personName(u),
    hint: [u.departmentId && departmentName.get(u.departmentId), u.email].filter(Boolean).join(', '),
  }));
};

export const departmentChoices = (found: readonly Department[]): MatchChoice[] =>
  found.map((d) => ({ id: d.id, label: d.name, hint: '' }));
