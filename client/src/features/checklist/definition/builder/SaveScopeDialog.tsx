import { useDeferredValue, useMemo, useState } from 'react';
import { ChevronDown, FileCheck, Layers, ListChecks, SearchX } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChecklistRecurrence, ChecklistSibling } from '../../../../api/checklistDefinitions';
import { Button, Collapse, InlineError, Modal, RadioCards, SearchField, Skeleton } from '../../../../components';
import { useDepartmentsQuery, useStoresQuery } from '../../hook';
import { RECURRENCE_LABEL, plural } from '../../checklistDisplay';
import { SettingChips } from './SettingChips';
import { shareTree, type SettingChange, type ShareStore } from './settingShare';
import { TickRow } from './TickRow';

type Scope = 'ONE' | 'ALL' | 'SOME';

const NONE: ReadonlySet<string> = new Set();
const SEARCH_FROM = 8;

interface PlacePickerProps {
  siblings: readonly ChecklistSibling[];
  ownStoreIds: readonly string[];
  picked: ReadonlySet<string>;
  onPick: (picked: ReadonlySet<string>) => void;
}

const PlacePicker = ({ siblings, ownStoreIds, picked, onPick }: PlacePickerProps) => {
  const { data: stores } = useStoresQuery();
  const { data: departments } = useDepartmentsQuery();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set(ownStoreIds));
  const tree = useMemo(
    () => (stores && departments ? shareTree({ siblings, stores, departments, ownStoreIds, query: deferredQuery }) : undefined),
    [siblings, stores, departments, ownStoreIds, deferredQuery],
  );

  if (!tree) return <Skeleton className="h-40 rounded-xl" />;

  const searching = !!deferredQuery.trim();
  const tick = (ids: readonly string[]) => {
    const on = ids.filter((id) => picked.has(id)).length;
    const checked = on === ids.length;
    return {
      checked,
      mixed: on > 0 && !checked,
      onChange: () => {
        const next = new Set(picked);
        ids.forEach((id) => (checked ? next.delete(id) : next.add(id)));
        onPick(next);
      },
    };
  };
  const toggleStore = (id: string) => setOpened((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const storeBlock = (store: ShareStore) => {
    const open = searching || opened.has(store.id);
    const on = store.checklistIds.filter((id) => picked.has(id)).length;
    return (
      <section key={store.id} aria-label={store.name} className="flex flex-col">
        <div className="flex items-stretch bg-surface-hover/50">
          <TickRow {...tick(store.checklistIds)} className="min-w-0 flex-1">
            <span className="min-w-0 flex-1 break-words t-card font-display font-bold text-text">{store.name}</span>
            <span className="shrink-0 t-meta tabular-nums text-text-muted">{on} of {store.checklistIds.length}</span>
          </TickRow>
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${open ? 'Hide' : 'Show'} the checklists in ${store.name}`}
            disabled={searching}
            onClick={() => toggleStore(store.id)}
            className="flex w-11 shrink-0 cursor-pointer items-center justify-center text-text-muted outline-none transition-colors duration-150 hover:text-text focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 disabled:cursor-default disabled:opacity-40"
          >
            <ChevronDown size={16} className={cn('transition-transform duration-150 ease-out', open && 'rotate-180')} aria-hidden />
          </button>
        </div>
        <Collapse open={open}>
          {store.departments.map((department) => (
            <div key={department.id} role="group" aria-label={`${department.name}, ${store.name}`} className="flex flex-col border-t border-border/50">
              <TickRow {...tick(department.checklists.map((c) => c.id))} className="pl-6">
                <span className="min-w-0 flex-1 break-words text-sm font-semibold text-text-secondary">{department.name}</span>
              </TickRow>
              {department.checklists.map((checklist) => (
                <TickRow key={checklist.id} {...tick([checklist.id])} className="pl-12 [contain-intrinsic-size:auto_2.75rem] [content-visibility:auto]">
                  <span className="min-w-0 flex-1 break-words text-sm text-text">{checklist.name}</span>
                  {!checklist.isActive && <span className="shrink-0 t-meta text-text-muted">Paused</span>}
                </TickRow>
              ))}
            </div>
          ))}
        </Collapse>
      </section>
    );
  };

  return (
    <div className="flex flex-col gap-2">
      {siblings.length > SEARCH_FROM && (
        <SearchField value={query} onChange={setQuery} label="Search stores, departments and checklists" placeholder="Search a store, department or checklist" className="sm:max-w-none" />
      )}
      {tree.length === 0 ? (
        <p className="flex items-center gap-2 px-2 py-3 text-sm text-text-muted">
          <SearchX size={16} className="shrink-0" aria-hidden />
          {searching ? `Nothing matches "${deferredQuery.trim()}"` : 'None of them runs in a store yet.'}
        </p>
      ) : (
        <div className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60">{tree.map(storeBlock)}</div>
      )}
    </div>
  );
};

interface SaveScopeDialogProps {
  open: boolean;
  onClose: () => void;
  changes: readonly SettingChange[];
  recurrence: ChecklistRecurrence;
  /** Undefined while they load. */
  siblings: readonly ChecklistSibling[] | undefined;
  failed: boolean;
  onRetry: () => void;
  ownStoreIds: readonly string[];
  /** The other checklists that take the changed settings; empty for just this one. */
  onSave: (definitionIds: string[]) => void;
}

/** Asked on Save when a setting changed that other checklists use too: keep it here, use it on all, or pick where. */
export const SaveScopeDialog = ({ open, onClose, changes, recurrence, siblings, failed, onRetry, ownStoreIds, onSave }: SaveScopeDialogProps) => {
  const [scope, setScope] = useState<Scope>('ONE');
  const [picked, setPicked] = useState(NONE);
  const total = siblings?.length ?? 0;
  const kind = RECURRENCE_LABEL[recurrence].toLowerCase();

  const ids: Record<Scope, () => string[]> = {
    ONE: () => [],
    ALL: () => (siblings ?? []).map((s) => s.id),
    SOME: () => [...picked],
  };
  const chosen = ids[scope]();
  const nothingPicked = scope === 'SOME' && picked.size === 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Where should this change apply?"
      footer={
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button variant="outline" onClick={onClose}>Keep editing</Button>
          <Button onClick={() => onSave(chosen)} disabled={nothingPicked} className="tabular-nums">
            {chosen.length ? `Save on ${plural(chosen.length + 1, 'checklist')}` : 'Save'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="t-meta text-text-muted">You changed</span>
          <SettingChips texts={changes.map((c) => c.text)} />
        </div>
        {failed && !siblings ? (
          <InlineError message="Couldn't load your other checklists. You can still save this one." onRetry={onRetry} />
        ) : !siblings ? (
          <Skeleton className="h-16 rounded-xl" />
        ) : total === 0 ? (
          <p className="text-sm text-text-secondary">You have no other {kind} checklists, so it is saved here only.</p>
        ) : (
          <RadioCards<Scope>
            label="Where the change applies"
            value={scope}
            onChange={setScope}
            className="grid-cols-1 @[34rem]:grid-cols-3"
            options={[
              { value: 'ONE', label: 'Only this checklist', description: 'The rest stay as they are', icon: FileCheck },
              { value: 'ALL', label: `All ${total + 1} ${kind} checklists`, description: 'In every store', icon: Layers, tone: 'bg-vivid-sky' },
              { value: 'SOME', label: 'Let me choose', description: 'By store or department', icon: ListChecks, tone: 'bg-gold-deep' },
            ]}
          />
        )}
        {siblings && (
          <Collapse open={scope === 'SOME'}>
            <PlacePicker siblings={siblings} ownStoreIds={ownStoreIds} picked={picked} onPick={setPicked} />
          </Collapse>
        )}
        {scope !== 'ONE' && (
          <p className="t-meta text-text-muted">Only what is listed above changes. Questions, people and stores stay each checklist’s own.</p>
        )}
      </div>
    </Modal>
  );
};
