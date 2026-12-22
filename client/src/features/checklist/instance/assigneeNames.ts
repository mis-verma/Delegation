import type { ChecklistInstance } from '../../../api/checklistInstances';

/** "Asha, Ravi +2" for the people on a run. */
export const assigneeNames = (ids: readonly string[], names: Map<string, string>): string => {
  const known = ids.map((id) => names.get(id)).filter((n): n is string => !!n);
  if (known.length === 0) return ids.length === 0 ? 'Nobody assigned' : `${ids.length} ${ids.length === 1 ? 'person' : 'people'}`;
  const shown = known.slice(0, 2).join(', ');
  return known.length > 2 ? `${shown} +${known.length - 2}` : shown;
};

/** "Ravi 11/12, Asha": on a shared run, whoever filled it comes first with how many questions they did. */
export const assigneeProgress = ({ assigneeIds, items }: Pick<ChecklistInstance, 'assigneeIds' | 'items'>, names: Map<string, string>): string => {
  const counted = items.filter((item) => !item.isNotApplicable);
  const doneBy = (id: string) => counted.filter((item) => item.completedBy === id).length;
  const started = assigneeIds.map((id) => ({ id, done: doneBy(id) })).filter((p) => p.done > 0).sort((a, b) => b.done - a.done);
  if (assigneeIds.length < 2 || started.length === 0) return assigneeNames(assigneeIds, names);
  const withCounts = new Map(names);
  for (const { id, done } of started) withCounts.set(id, `${names.get(id) ?? 'Unknown'} ${done}/${counted.length}`);
  const startedIds = new Set(started.map((p) => p.id));
  return assigneeNames([...startedIds, ...assigneeIds.filter((id) => !startedIds.has(id))], withCounts);
};
