import { describe, expect, it } from 'vitest';
import type { ExplorerResponse, ExplorerRow } from '../../api/scores';
import type { AssignableUser } from '../../api/users';
import { exportRowsFor, scoreReport, sectionOf, summaryRows } from './scoreExport';
import { canEmailScores, subjectFor, suggestedRecipients } from './scoreEmail';
import { modulesForFilter } from './scoresDisplay';

const block = (due: number, done: number, late: number, completion: number | null, compliance: number | null, score: number | null) => ({
  due, done, late, onTime: done - late, notDone: due - done, open: 1, completion, compliance, onTimeOfFinishedPct: done ? 75 : null, metDeadlinePct: null, score,
});

const row = (id: string, extra: Partial<ExplorerRow> = {}): ExplorerRow => ({
  id, name: id, kind: 'person', departmentName: 'Sales',
  checklist: { ...block(10, 8, 2, 80, 90, 85), wGood: 9, wScored: 10, submitted: 5, approved: 4, questionsDue: 120, questionsDone: 100.4, answersChecked: 95, answersRight: 88 },
  // Two of the four on time are still waiting for approval, so the server counts only two of them as on time.
  ticket: { ...block(5, 4, 0, 80, 60, 60), onTime: 2, waitingOnTime: 2, reopened: 1 },
  delegation: { ...block(0, 0, 0, null, null, null), waitingOnTime: 0, overdue: 0 },
  overall: 77.5, totalDue: 15, rankable: true, shared: { runsSharedWithOthers: 3 },
  ...extra,
});

const all = modulesForFilter(undefined);
const lineOf = (rows: readonly (readonly unknown[])[], name: string) => {
  const line = rows.find((r) => r[0] === name)!;
  return Object.fromEntries(rows[0].map((head, i) => [head, line[i]]));
};

describe('exportRowsFor', () => {
  const rows = exportRowsFor('person', [row('Asha'), row('Ravi', { overall: 90 })], all, row('total'));

  it('carries every figure for each kind of work', () => {
    expect(lineOf(rows, 'Asha')).toMatchObject({
      Department: 'Sales', Rank: 2, 'Overall score %': 77.5, 'All work due': 15,
      'Checklists due': 10, 'Checklists done': 8, 'Checklists on time': 6, 'Checklists late': 2, 'Checklists not done': 2, 'Checklists still open': 1,
      'Checklists completion %': 80, 'Checklists compliance %': 90, 'Questions due': 120, 'Questions not answered': 19.6, 'Answers right': 88,
      'Tickets on time': 4, 'Tickets sent back or reopened': 1, 'Tickets compliance %': 60, 'Delegations due': 0, 'Delegations completion %': null,
    });
  });
  it('ends with the total, which is never ranked', () => {
    expect(rows.at(-1)?.[0]).toBe('Total');
    expect(lineOf(rows, 'Total').Rank).toBeNull();
  });
  it('gives every line as many cells as the header', () => {
    expect(new Set(rows.map((r) => r.length)).size).toBe(1);
  });
});

describe('summaryRows', () => {
  it('averages the kinds of work that had something due, and adds up the counts', () => {
    expect(lineOf(summaryRows(row('total'), all), 'Overall')).toMatchObject({ 'Score %': 77.5, 'Completion %': 80, 'Compliance %': 75, Due: 15, Done: 12, 'On time': 10, Late: 2, 'Not done': 3 });
  });
  it('drops the overall line when only one kind of work is shown', () => {
    expect(summaryRows(row('total'), ['ticket']).map((r) => r[0])).toEqual(['Work', 'Tickets', undefined, 'More figures', 'Tickets sent back or reopened']);
  });
});

describe('scoreReport', () => {
  const data = (view: ExplorerResponse['view'], rows: ExplorerRow[]) => ({ view, rows, total: row('total'), unassigned: view === 'person' ? row('Unassigned', { overall: 10, rankable: false }) : null }) as ExplorerResponse;

  it('has a summary, a sheet per list and the explanations', () => {
    const report = scoreReport({ total: row('total'), modules: all, sections: [sectionOf(data('person', [row('Asha')])), sectionOf(data('module', [row('Tickets')])), sectionOf(data('store', []))] });
    expect(report.sheets.map((s) => s.name)).toEqual(['Summary', 'People', 'How it is calculated']);
    expect(report.count).toBe(2);
  });
  it('scores checklists on checklists alone', () => {
    const { sheets } = scoreReport({ total: row('total'), modules: all, sections: [sectionOf(data('checklist', [row('Opening')]))] });
    expect(lineOf(sheets[1].rows, 'Total')).toMatchObject({ 'Overall score %': 85, 'All work due': 10 });
    expect(sheets[1].rows[0]).not.toContain('Tickets due');
  });
  it('narrows a list to one kind of work and leaves out rows without it', () => {
    const section = sectionOf(data('person', [row('Asha')]), 'delegation');
    expect(section.rows).toEqual([]);
    expect(sectionOf(data('person', [row('Asha')]), 'ticket').rows[0]).toMatchObject({ overall: 60, totalDue: 5 });
  });
});

describe('emailing a report', () => {
  const person = (id: string, role: AssignableUser['role'], departmentId: string, storeId: string) => ({ id, role, departmentId, storeId, firstName: id, lastName: null, email: `${id}@example.com` }) as AssignableUser;
  const people = [person('head', 'MANAGER', 'sales', 'rohru'), person('staff', 'AGENT', 'sales', 'rohru'), person('other', 'SENIOR', 'stock', 'rohru')];

  it('suggests the person, or the heads of the department or store', () => {
    expect(suggestedRecipients({ kind: 'person', id: 'staff' }, people)).toEqual(['staff']);
    expect(suggestedRecipients({ kind: 'department', id: 'sales' }, people)).toEqual(['head']);
    expect(suggestedRecipients({ kind: 'store', id: 'rohru' }, people)).toEqual(['head', 'other']);
    expect(suggestedRecipients({ kind: 'org', id: '' }, people)).toEqual([]);
  });
  it('starts from the narrowest thing on the page, and keeps a head to their department', () => {
    expect(subjectFor({ storeId: 's', departmentId: 'd', personId: 'p' })).toEqual({ kind: 'person', id: 'p' });
    expect(subjectFor({ storeId: 's', departmentId: 'd' })).toEqual({ kind: 'department', id: 'd' });
    expect(subjectFor({ storeId: 's' })).toEqual({ kind: 'store', id: 's' });
    expect(subjectFor({ ownDepartmentId: 'mine' })).toEqual({ kind: 'department', id: 'mine' });
    expect(subjectFor({})).toEqual({ kind: 'org', id: '' });
  });
  it('is not offered to the read-only owner or to staff', () => {
    expect(['ADMIN', 'PC', 'MANAGER', 'SENIOR'].every((r) => canEmailScores(r as AssignableUser['role']))).toBe(true);
    expect(['OWNER', 'AGENT', 'USER'].some((r) => canEmailScores(r as AssignableUser['role']))).toBe(false);
  });
});
