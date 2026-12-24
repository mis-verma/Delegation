import type { Role } from '../../api/auth';
import type { ScoreEmailSubject } from '../../api/scores';
import type { AssignableUser } from '../../api/users';

/** The server takes at most this many people in one go. */
export const MAX_EMAIL_PEOPLE = 20;

export interface EmailSubject { kind: ScoreEmailSubject; id: string }

const HEADS: ReadonlySet<Role> = new Set(['MANAGER', 'SENIOR']);
/** The owner's account is read only, so it exports but does not send. */
const SENDERS: ReadonlySet<Role> = new Set(['ADMIN', 'PC', ...HEADS]);

export const canEmailScores = (role: Role | undefined): boolean => !!role && SENDERS.has(role);
export const isPinnedToDepartment = (role: Role | undefined): boolean => !!role && HEADS.has(role);

/** Who a report is usually for: the person themselves, or the heads of the department or store. */
export const suggestedRecipients = ({ kind, id }: EmailSubject, people: readonly AssignableUser[]): string[] => {
  if (kind === 'org' || !id) return [];
  const isFor: Record<Exclude<ScoreEmailSubject, 'org'>, (p: AssignableUser) => boolean> = {
    person: (p) => p.id === id,
    department: (p) => p.departmentId === id && HEADS.has(p.role),
    store: (p) => p.storeId === id && HEADS.has(p.role),
  };
  return people.filter(isFor[kind]).map((p) => p.id).slice(0, MAX_EMAIL_PEOPLE);
};

/** What a page is narrowed to right now. */
export interface PageScope { storeId?: string; departmentId?: string; personId?: string; ownDepartmentId?: string }

/** What the page is narrowed to, narrowest first. A head's report always starts at their own department. */
export const subjectFor = ({ storeId, departmentId, personId, ownDepartmentId }: PageScope): EmailSubject => {
  if (personId) return { kind: 'person', id: personId };
  const department = ownDepartmentId || departmentId;
  if (department) return { kind: 'department', id: department };
  return storeId ? { kind: 'store', id: storeId } : { kind: 'org', id: '' };
};
