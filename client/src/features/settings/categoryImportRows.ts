import type { CategoryHistoryPreview, CategoryPriority, CategoryProposal, ProposalSubcategory } from '../../api/categories';
import type { CategoryDefaults } from './hook';

export type CategoryRow = CategoryProposal & { selected: boolean; hours: string };

export const MIN_ROWS_BY_DEFAULT = 3;

export const newSubcategories = (row: CategoryProposal) => row.subcategories.filter((sub) => !sub.exists);

export const isActionable = (row: CategoryProposal) => !row.exists || newSubcategories(row).length > 0;

export interface RowOptions {
  departmentId: string;
  fillHead: boolean;
  defaultHours: string;
  mapping: Record<string, string>;
  /** Used for rows that name no team or priority of their own. */
  blankDepartmentId: string;
  blankPriority: CategoryPriority | null;
}

export const EMPTY_OPTIONS: RowOptions = { departmentId: '', fillHead: true, defaultHours: '', mapping: {}, blankDepartmentId: '', blankPriority: null };

export const defaultOptions = (defaults: CategoryDefaults): RowOptions => ({
  departmentId: '',
  fillHead: defaults.headWhenBlank,
  defaultHours: defaults.tatHours ? String(defaults.tatHours) : '',
  mapping: {},
  blankDepartmentId: defaults.departmentId,
  blankPriority: defaults.priority,
});

export const toRows = (data: CategoryHistoryPreview, options: RowOptions): CategoryRow[] => {
  const minRows = data.isList ? 1 : MIN_ROWS_BY_DEFAULT;
  const headNames = new Map(data.heads.map((h) => [h.departmentId, h]));
  return data.proposals.map((p) => {
    const mapped = p.departmentText ? options.mapping[p.departmentText] : undefined;
    const blankTeam = !p.departmentText && data.departments.some((d) => d.id === options.blankDepartmentId) ? options.blankDepartmentId : null;
    const departmentId = options.departmentId || mapped || p.departmentId || blankTeam;
    const keepsPerson = p.assigneeSource === 'column';
    const head = !keepsPerson && options.fillHead && departmentId ? headNames.get(departmentId) : undefined;
    return {
      ...p,
      priority: p.priority ?? options.blankPriority,
      departmentId,
      assigneeId: keepsPerson ? p.assigneeId : (head?.personId ?? null),
      personName: keepsPerson ? p.personName : (head?.name ?? null),
      subcategories: p.subcategories.map((sub) => {
        const subMapped = sub.departmentName ? options.mapping[sub.departmentName] : undefined;
        const subDepartmentId = subMapped || sub.departmentId;
        const subKeepsPerson = sub.assigneeSource === 'column';
        const subHead = !subKeepsPerson && options.fillHead && (subDepartmentId || departmentId) ? headNames.get(subDepartmentId || departmentId || '') : undefined;
        return {
          ...sub,
          departmentId: subDepartmentId,
          assigneeId: subKeepsPerson ? sub.assigneeId : (subHead?.personId ?? null),
          personName: subKeepsPerson ? sub.personName : (subHead?.name ?? null),
        };
      }),
      selected: p.exists ? newSubcategories(p).length > 0 : !!departmentId && p.rowCount >= minRows,
      hours: p.tatHours ? String(p.tatHours) : options.defaultHours,
    };
  });
};

export const hasOwnValues = (sub: ProposalSubcategory) =>
  !!sub.departmentId || !!sub.priority || sub.tatHours !== null || !!sub.assigneeId;

/** Team names in the file with no exact match, how many rows use each, and the closest team. */
export const unmatchedTeams = (preview: CategoryHistoryPreview | null) => {
  const found = new Map<string, { rows: number; guess: string }>();
  const note = (text: string | null, guess: string | null) => {
    if (!text) return;
    const entry = found.get(text) ?? { rows: 0, guess: guess ?? '' };
    entry.rows += 1;
    found.set(text, entry);
  };
  for (const p of preview?.proposals ?? []) {
    if (p.departmentMatch !== 'exact') note(p.departmentText, p.departmentId);
    for (const sub of p.subcategories) if (!sub.departmentId && !sub.exists) note(sub.departmentName, null);
  }
  return [...found].map(([text, entry]) => ({ text, ...entry }));
};
