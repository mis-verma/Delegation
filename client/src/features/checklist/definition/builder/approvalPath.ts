import type { AssignableUser } from '../../../../api/users';
import type { ChecklistResponseMode } from '../../../../api/checklistDefinitions';

export interface ApprovalPath {
  /** Department heads who check it before the final approval. */
  headIds: string[];
  /** Some or all of the checklists have no head to check them, so they go straight to the final approval. */
  skipsHead: 'never' | 'sometimes' | 'always';
  /** Departments that have no head at all, for the checklists that skip this. */
  headlessDepartmentIds: string[];
  /** A PC fills one in, and another PC may not approve it. */
  pcFillsIn: boolean;
  /** Picked to approve, but they fill it in themselves. An Admin may still approve their own. */
  ownReviewerIds: string[];
}

const isHead = (user: AssignableUser) => user.role === 'MANAGER' || user.role === 'SENIOR';

const COPY_OF: Record<ChecklistResponseMode, (user: AssignableUser) => string> = {
  SHARED: () => '',
  PER_DEPARTMENT: (user) => user.departmentId ?? '',
  PER_USER: (user) => user.id,
};

/** One entry for each checklist a day makes, the way the server splits them between stores, departments and people. */
const splitCopies = (fillers: readonly AssignableUser[], mode: ChecklistResponseMode, storeCount: number) => {
  const copies = new Map<string, AssignableUser[]>();
  for (const user of fillers) {
    const key = `${storeCount > 1 ? user.storeId ?? '' : ''}|${COPY_OF[mode](user)}`;
    copies.set(key, [...(copies.get(key) ?? []), user]);
  }
  return [...copies.values()];
};

interface ApprovalPathInput {
  assigneeIds: readonly string[];
  reviewerIds: readonly string[];
  responseMode: ChecklistResponseMode;
  storeCount: number;
  /** Each sub-department's main department, for a critical checklist: its head looks after those as well. */
  mainDepartmentOf?: ReadonlyMap<string, string>;
}

const NO_MAIN_DEPARTMENTS: ReadonlyMap<string, string> = new Map();

/** Follows the server's rule: a head of the people's department checks first, unless they fill that checklist in too or a PC does. */
export const approvalPathOf = (
  { assigneeIds, reviewerIds, responseMode, storeCount, mainDepartmentOf = NO_MAIN_DEPARTMENTS }: ApprovalPathInput,
  users: readonly AssignableUser[],
): ApprovalPath => {
  const picked = new Set(assigneeIds);
  const fillers = users.filter((user) => picked.has(user.id));
  const heads = users.filter(isHead);
  const isHeadOf = (head: AssignableUser, departmentId: string) => head.departmentId === departmentId || (!!head.departmentId && head.departmentId === mainDepartmentOf.get(departmentId));

  const copies = splitCopies(fillers, responseMode, storeCount).map((people) => {
    const departments = new Set(people.map((person) => person.departmentId).filter((id): id is string => !!id));
    const hasPc = people.some((person) => person.role === 'PC');
    const headIds = hasPc ? [] : heads.filter((head) => !people.includes(head) && [...departments].some((id) => isHeadOf(head, id))).map((head) => head.id);
    return { departments, headIds, hasPc };
  });
  const headless = copies.filter((copy) => copy.headIds.length === 0);
  const admins = new Set(users.filter((user) => user.role === 'ADMIN').map((user) => user.id));

  return {
    headIds: [...new Set(copies.flatMap((copy) => copy.headIds))],
    skipsHead: headless.length === 0 ? 'never' : headless.length === copies.length ? 'always' : 'sometimes',
    headlessDepartmentIds: [...new Set(headless.filter((copy) => !copy.hasPc).flatMap((copy) => [...copy.departments]))].filter((id) => !heads.some((head) => isHeadOf(head, id))),
    pcFillsIn: copies.some((copy) => copy.hasPc),
    ownReviewerIds: reviewerIds.filter((id) => picked.has(id) && !admins.has(id)),
  };
};
