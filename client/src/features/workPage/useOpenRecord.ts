import { useKeptOnBack } from '../../lib/useKeptOnBack';
import { useDetailBeside } from './RecordDetail';

interface Picked {
  id: string;
  /** The one after it, to go on with if it was decided on a page of its own. */
  nextId?: string;
}

/** Which record of a list is open. Beside the list the first one is open until another is picked; elsewhere nothing is. */
export const useOpenRecord = <T extends { id: string }>(records: readonly T[], initialId: string | null = null) => {
  const beside = useDetailBeside();
  const [picked, setPicked] = useKeptOnBack<Picked | null>('open-record', initialId ? { id: initialId } : null);
  const find = (id?: string) => records.find((r) => r.id === id);
  const record = find(picked?.id) ?? (beside ? find(picked?.nextId) ?? records[0] : undefined);
  /** The record `by` places away in the list, kept inside it. */
  const neighbour = (by: number) => {
    const at = records.findIndex((r) => r.id === record?.id);
    return records[Math.min(records.length - 1, Math.max(0, at + by))];
  };
  const pick = (next: { id: string }) => setPicked({ id: next.id, nextId: records[records.findIndex((r) => r.id === next.id) + 1]?.id });
  return {
    record,
    /** The row to tint, only while its details are in view beside it. */
    selectedId: beside ? record?.id : undefined,
    open: pick,
    close: () => setPicked(null),
    /** Steps through the list beside the details. */
    step: (by: 1 | -1) => { const next = neighbour(by); if (beside && next) pick(next); },
    /** For a record that leaves the list: on to the one after it, or back to the list where that is a page. */
    leave: () => {
      const next = neighbour(1);
      const after = next?.id === record?.id ? neighbour(-1) : next;
      if (beside && after) pick(after);
      else setPicked(null);
    },
  };
};
