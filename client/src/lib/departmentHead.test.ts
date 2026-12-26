import { describe, expect, it } from 'vitest';
import { leadsDepartment } from './departmentHead';

describe('leadsDepartment', () => {
  const head = { role: 'SENIOR' as const, departmentId: 'solan', reportingDepartmentIds: ['rohru'] };

  it('covers the head’s own department and those that report to it', () => {
    expect(leadsDepartment(head, 'solan')).toBe(true);
    expect(leadsDepartment(head, 'rohru')).toBe(true);
    expect(leadsDepartment(head, 'audit')).toBe(false);
    expect(leadsDepartment(head, null)).toBe(false);
  });

  it('gives nobody but a head a department', () => {
    expect(leadsDepartment({ ...head, role: 'USER' }, 'solan')).toBe(false);
    expect(leadsDepartment({ ...head, role: 'PC' }, 'rohru')).toBe(false);
    expect(leadsDepartment({ role: 'MANAGER', departmentId: null }, 'solan')).toBe(false);
    expect(leadsDepartment(undefined, 'solan')).toBe(false);
  });
});
