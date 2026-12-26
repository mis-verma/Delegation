import { useLayoutEffect, useMemo, useRef } from 'react';
import { SlidingTabs, type SlidingTabOption } from '../../components';
import type { ApprovalBoardEntry } from '../../api/checklistInstances';
import { entryKey } from './approvalBoard';

interface StoreSwitchProps {
  stores: readonly ApprovalBoardEntry[];
  value: string;
  onPick: (store: ApprovalBoardEntry) => void;
}

/** Moves between the stores of one checklist. The badge is how many still wait there. */
export const StoreSwitch = ({ stores, value, onPick }: StoreSwitchProps) => {
  const options = useMemo((): SlidingTabOption<string>[] => [...stores]
    .sort((a, b) => a.storeName.localeCompare(b.storeName))
    .map((store) => ({
      value: entryKey(store),
      label: store.storeName,
      badge: store.pending,
      ariaLabel: store.pending > 0 ? `${store.storeName}, ${store.pending} pending` : store.storeName,
    })), [stores]);
  const holder = useRef<HTMLDivElement>(null);
  // With many stores the row scrolls sideways, so the open one is brought into view.
  useLayoutEffect(() => {
    const active = holder.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    const row = active?.parentElement;
    if (row) row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, [value]);
  const pick = (key: string) => {
    const store = stores.find((entry) => entryKey(entry) === key);
    if (store) onPick(store);
  };
  return (
    <div ref={holder} className="flex min-w-0">
      <SlidingTabs label="Store" value={value} options={options} onChange={pick} size="sm" pressed />
    </div>
  );
};
