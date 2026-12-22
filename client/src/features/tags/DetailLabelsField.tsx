import { useState, type ReactNode } from 'react';
import { Tag as TagIcon } from 'lucide-react';
import { LabelsField } from './LabelsField';
import { useTagsQuery } from './hook';
import { TagChip } from '../../components/tagChip';
import type { Tag } from '../../api/tags';

interface DetailLabelsFieldProps {
  current: Tag[];
  onSave: (tagIds: string[]) => void;
  canCreate: boolean;
  readOnly: boolean;
  headingClassName: string;
  hideHeading?: boolean;
  iconOnly?: boolean;
  lockApplied?: boolean;
}

const LabelledRow = ({ children }: { children: ReactNode }) => (
  <section className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3" aria-label="Labels">
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-800 text-white" aria-hidden="true">
      <TagIcon className="size-4" strokeWidth={2.25} />
    </span>
    <div className="flex min-w-0 flex-col gap-1.5">
      <h3 className="t-meta font-display font-semibold text-text-muted">Labels</h3>
      {children}
    </div>
  </section>
);

export const DetailLabelsField = ({ current, onSave, canCreate, readOnly, headingClassName, hideHeading = false, iconOnly = false, lockApplied = false }: DetailLabelsFieldProps) => {
  const { data: tags } = useTagsQuery();
  const serverIds = current.map((t) => t.id).join(',');
  const [ids, setIds] = useState<string[]>(() => current.map((t) => t.id));
  const [syncedFrom, setSyncedFrom] = useState(serverIds);
  if (serverIds !== syncedFrom) {
    setSyncedFrom(serverIds);
    setIds(current.map((t) => t.id));
  }

  if (readOnly) {
    if (!current.length) return null;
    if (iconOnly) {
      return (
        <LabelledRow>
          <div className="flex min-w-0 flex-wrap gap-1.5">
            {current.map((t) => <TagChip key={t.id} tag={t} showLabelOnMobile />)}
          </div>
        </LabelledRow>
      );
    }
    return (
      <div className="flex flex-col gap-2">
        {!hideHeading && (
          <h3 className={headingClassName}>
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary-800 text-white" aria-hidden="true"><TagIcon className="size-3.5" strokeWidth={2.25} /></span>
            Labels
          </h3>
        )}
        <div className="flex flex-wrap gap-1.5">
          {current.map((t) => (
            <TagChip key={t.id} tag={t} showLabelOnMobile />
          ))}
        </div>
      </div>
    );
  }

  const known = [...(tags ?? [])];
  for (const t of current) if (!known.some((k) => k.id === t.id)) known.push(t);

  if (iconOnly) {
    return (
      <LabelledRow>
        <LabelsField hideHeading tags={known} selectedIds={ids} onChange={(next) => { setIds(next); onSave(next); }} canCreate={canCreate} lockedIds={lockApplied ? current.map((t) => t.id) : undefined} />
      </LabelledRow>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className={headingClassName}>
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary-800 text-white" aria-hidden="true"><TagIcon className="size-3.5" strokeWidth={2.25} /></span>
        Labels
        <span className="ml-auto inline-flex h-5 min-w-9 items-center justify-center rounded-full bg-surface-hover px-2 t-meta font-display font-semibold text-text-muted tabular-nums">{ids.length}/12</span>
      </h3>
      <LabelsField
        hideHeading
        tags={known}
        selectedIds={ids}
        onChange={(next) => { setIds(next); onSave(next); }}
        canCreate={canCreate}
        lockedIds={lockApplied ? current.map((t) => t.id) : undefined}
      />
    </div>
  );
};
