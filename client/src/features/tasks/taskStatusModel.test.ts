import { describe, expect, it } from 'vitest';
import { moveKindOf, quickMoveRemark } from './taskStatusModel';

describe('quickMoveRemark', () => {
  it('has a remark ready when starting or resuming is left blank', () => {
    expect(quickMoveRemark('todo', 'in_progress')).toBe('Started work.');
    expect(quickMoveRemark('on_hold', 'in_progress')).toBe('Resumed work.');
  });

  it('needs a written remark on every other move', () => {
    expect(quickMoveRemark('in_progress', 'pending_approval')).toBeUndefined();
    expect(quickMoveRemark('in_progress', 'on_hold')).toBeUndefined();
    expect(quickMoveRemark('in_progress', 'todo')).toBeUndefined();
    expect(quickMoveRemark('done', 'in_progress')).toBeUndefined();
  });
});

describe('moveKindOf', () => {
  it('names each move that needs a reason', () => {
    expect(moveKindOf('in_progress', 'pending_approval')).toBe('review');
    expect(moveKindOf('todo', 'on_hold')).toBe('hold');
    expect(moveKindOf('done', 'in_progress')).toBe('reopen');
    expect(moveKindOf('in_progress', 'todo')).toBe('back');
    expect(moveKindOf('todo', 'in_progress')).toBe('quick');
  });
});
