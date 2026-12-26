import { useState } from 'react';
import { AlertTriangle, Copy, Plus, Trash2 } from 'lucide-react';
import { Button, Combobox, Dropdown, InlineError, NoticeBanner, SmoothShow, ToggleChip, useConfirm } from '../../../../components';
import { useSlideFrom } from '../../../../lib/useSlideFrom';
import { useSmoothHeight } from '../../../../lib/useSmoothHeight';
import { fullName } from '../../../admin/users/userDisplay';
import { useUsersQuery } from '../../../admin/hook';
import { useDressTypesQuery } from '../../../admin/dressTypes/hook';
import { DressTypeFormDialog } from '../../../admin/dressTypes/DressTypeFormDialog';
import { AuditItemList } from './AuditItemList';
import {
  MAIN_LIST, MEN_LIST, WOMEN_LIST, firstFilledList, listForPerson, listIdsOf, listItems, listPatch, mergeItems, type AuditSetup,
} from './auditLists';

const FIXED_LABEL: Record<string, string> = { [MAIN_LIST]: 'Everyone', [WOMEN_LIST]: 'Women', [MEN_LIST]: 'Men' };
const GENDER_LABEL = { FEMALE: 'Women', MALE: 'Men' } as const;

const NAMES_SHOWN = 3;
const shortNames = (names: readonly string[]) =>
  (names.length > NAMES_SHOWN ? `${names.slice(0, NAMES_SHOWN).join(', ')} and ${names.length - NAMES_SHOWN} more` : names.join(', '));

interface AuditUniformListsProps {
  setup: AuditSetup;
  onChange: (patch: Partial<AuditSetup>) => void;
  /** The people being audited, to show who each list is for. */
  personIds: readonly string[];
}

/** What to tick for each person: one list at a time, with who it is used for. */
export const AuditUniformLists = ({ setup, onChange, personIds }: AuditUniformListsProps) => {
  const confirm = useConfirm();
  const { data: dressTypes, isLoading, isError, refetch } = useDressTypesQuery();
  const { data: users } = useUsersQuery();
  const [creatingName, setCreatingName] = useState<string | null>(null);
  const [picked, setPicked] = useState<string>(() => firstFilledList(setup) ?? MAIN_LIST);

  const listIds = listIdsOf(setup);
  const active = listIds.includes(picked) ? picked : MAIN_LIST;
  const items = listItems(setup, active);
  const slideFrom = useSlideFrom(listIds.indexOf(active));
  const listBox = useSmoothHeight<HTMLDivElement>(active);
  const isDressType = !(active in FIXED_LABEL);
  const nameOf = (id: string) => FIXED_LABEL[id] ?? dressTypes?.find((t) => t.id === id)?.name ?? (isLoading ? 'Loading' : 'Removed type');

  const wanted = new Set(personIds);
  const audited = (users ?? []).filter((u) => wanted.has(u.id)).map((u) => ({ name: fullName(u), list: listForPerson(setup, u) }));
  const usedFor = audited.filter((p) => p.list === active).map((p) => p.name);
  const without = audited.filter((p) => p.list === null).map((p) => p.name);

  const setItems = (next: string[]) => onChange(listPatch(setup, active, next));
  const addType = (id: string) => {
    if (!id) return;
    if (!(id in setup.accessoriesByType)) onChange(listPatch(setup, id, []));
    setPicked(id);
  };
  const removeType = async () => {
    if (items.length > 0) {
      const ok = await confirm({
        title: `Remove the ${nameOf(active)} list?`,
        description: 'Its items are deleted from this question. People with this dress type are then checked against the Women, Men or Everyone list.',
        confirmLabel: 'Remove list',
        cancelLabel: 'Keep it',
        variant: 'danger',
      });
      if (!ok) return;
    }
    const { [active]: _removed, ...accessoriesByType } = setup.accessoriesByType;
    onChange({ accessoriesByType });
    setPicked(MAIN_LIST);
  };

  const toggleCritical = (name: string) => {
    const list = setup.criticalAccessories;
    onChange({ criticalAccessories: list.includes(name) ? list.filter((n) => n !== name) : [...list, name] });
  };
  const setPoints = (name: string, value: number) => {
    const { [name]: _old, ...rest } = setup.accessoryPoints;
    onChange({ accessoryPoints: value === 1 ? rest : { ...rest, [name]: value } });
  };

  const copySources = listIds.filter((id) => id !== active && listItems(setup, id).length > 0);

  return (
    <section aria-label="What to check" className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <span className="t-label">What to check</span>
        <div className="flex items-center gap-1">
          {copySources.length > 0 && (
            <Dropdown
              align="end"
              title={`Add items to ${nameOf(active)}`}
              trigger={<Button type="button" variant="ghost" size="sm" className="pointer-coarse:h-11"><Copy aria-hidden />Add from</Button>}
              items={copySources.map((id) => ({ label: `${nameOf(id)} (${listItems(setup, id).length})`, onClick: () => setItems(mergeItems(items, listItems(setup, id))) }))}
            />
          )}
          {isDressType && (
            <Button type="button" variant="ghost" size="sm" onClick={() => void removeType()} aria-label={`Remove the ${nameOf(active)} list`} className="hover:bg-danger/10 hover:text-danger pointer-coarse:h-11">
              <Trash2 aria-hidden />Remove list
            </Button>
          )}
        </div>
      </div>

      <div role="group" aria-label="Lists" className="flex flex-wrap items-center gap-1.5">
        {listIds.map((id) => {
          const count = listItems(setup, id).length;
          return (
            <ToggleChip key={id} on={id === active} onClick={() => setPicked(id)}>
              {nameOf(id)}
              {count > 0 && <span className="font-bold tabular-nums opacity-75">{count}</span>}
            </ToggleChip>
          );
        })}
        <div className="w-40">
          <Combobox
            value=""
            onChange={addType}
            isLoading={isLoading}
            icon={Plus}
            className="sm:pointer-fine:h-8 sm:pointer-fine:min-h-8"
            label="Dress type"
            placeholder="Dress type"
            options={(dressTypes ?? []).filter((t) => t.isActive && !(t.id in setup.accessoriesByType)).map((t) => ({ value: t.id, label: t.name, hint: t.gender ? GENDER_LABEL[t.gender] : undefined }))}
            onCreateNew={setCreatingName}
            createNewLabel="Create new type"
          />
        </div>
      </div>
      {isError && <InlineError message="Couldn't load the dress types." onRetry={() => void refetch()} />}

      <div ref={listBox}>
        {/* Keyed, so it slides in from its side and half-typed text never carries over to another list. */}
        <div key={active} style={slideFrom} className="tab-slide flex flex-col gap-2">
          <AuditItemList
            label={nameOf(active)}
            items={items}
            onChange={setItems}
            critical={setup.criticalAccessories}
            onToggleCritical={toggleCritical}
            points={setup.accessoryPoints}
            onPointsChange={setPoints}
          />

          <p className="t-meta text-text-muted">
            {usedFor.length > 0 && <>Used for <span className="font-semibold text-text-secondary">{shortNames(usedFor)}</span>. </>}
            {items.length > 0
              ? 'The shield fails a person who misses that item.'
              : active !== MAIN_LIST && 'While this is empty, they are checked against the Everyone list.'}
          </p>
        </div>
        <SmoothShow show={without.length > 0}>
          <NoticeBanner tone="warning" icon={AlertTriangle} className="mt-2">
            {shortNames(without)} {without.length === 1 ? 'has' : 'have'} nothing to tick, so {without.length === 1 ? 'gets' : 'they get'} no score. Add items under Everyone.
          </NoticeBanner>
        </SmoothShow>
      </div>

      {creatingName !== null && (
        <DressTypeFormDialog nested prefillName={creatingName} onClose={() => setCreatingName(null)} onCreated={(created) => addType(created.id)} />
      )}
    </section>
  );
};
