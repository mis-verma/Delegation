import { describe, expect, it } from 'vitest';
import { autoTitleFor } from './autoTitle';
import { missingTicketFields } from './missingTicketFields';
import { buildTicketSchema } from './ticketFormSchema';

const subcategoryRequired = (id: string | undefined) => id === 'withSub';
const schema = buildTicketSchema({ subcategoryRequired });
const errorsOf = (value: object) => {
  const result = schema.safeParse({ title: '', description: '', priority: 'MEDIUM', ...value });
  return result.success ? [] : result.error.issues.map((issue) => issue.path[0]);
};

describe('ticket form rules', () => {
  it('reports every empty Manual field in one go', () => {
    expect(errorsOf({ assignmentMode: 'MANUAL' }).sort()).toEqual(['departmentId', 'description', 'dueDate', 'title']);
  });

  it('asks for the category on an empty Auto form', () => {
    expect(errorsOf({ assignmentMode: 'AUTO' })).toContain('categoryId');
  });

  it('asks for the subcategory of an optional Manual category', () => {
    expect(errorsOf({ assignmentMode: 'MANUAL', categoryId: 'withSub' })).toContain('subcategoryId');
    expect(errorsOf({ assignmentMode: 'MANUAL', categoryId: 'plain' })).not.toContain('subcategoryId');
  });

  it('leaves the Auto due time optional, but refuses one that has passed', () => {
    const auto = { assignmentMode: 'AUTO', categoryId: 'plain', title: 'Printer down', dueTime: '18:00' };
    expect(errorsOf(auto)).toEqual([]);
    expect(errorsOf({ ...auto, dueDate: '2020-01-01' })).toEqual(['dueDate']);
  });

  it('accepts a short category name as the filled-in title', () => {
    expect(autoTitleFor('IT')).toBe('IT problem');
    expect(autoTitleFor('Wi-Fi')).toBe('Wi-Fi');
    expect(errorsOf({ assignmentMode: 'AUTO', categoryId: 'plain', title: autoTitleFor('IT') })).toEqual([]);
  });
});

describe('missingTicketFields', () => {
  it('waits for a required subcategory and never asks for the optional Auto description', () => {
    const fields = { assignmentMode: 'AUTO', categoryId: 'withSub', title: 'Printer down' } as const;
    expect(missingTicketFields(fields, subcategoryRequired)).toEqual(['subcategory']);
    expect(missingTicketFields({ ...fields, subcategoryId: 's' }, subcategoryRequired)).toEqual([]);
  });

  it('lists what Manual needs in form order', () => {
    expect(missingTicketFields({ assignmentMode: 'MANUAL' }, subcategoryRequired)).toEqual(['department', 'due date', 'title', 'description']);
  });
});
