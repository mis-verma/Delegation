import { ArrowRight, Merge } from 'lucide-react';
import { Button } from '../../../components';
import { LabelNameChip } from './labelParts';
import type { TagDuplicateGroup } from '../../../api/tags';
import { plural } from './labelUsage';

interface DuplicateGroupsProps {
  groups: readonly TagDuplicateGroup[];
  busyKey: string | null;
  canMerge: boolean;
  onMerge: (group: TagDuplicateGroup) => void;
}

export const DuplicateGroups = ({ groups, busyKey, canMerge, onMerge }: DuplicateGroupsProps) => {
  if (groups.length === 0) return null;
  return (
    <section aria-label="Labels that look like the same thing" className="flex flex-col gap-3 rounded-2xl border border-warning/40 bg-warning/5 p-3 sm:p-4">
      <div className="flex flex-col gap-0.5">
        <h3 className="t-card font-display font-bold text-text">
          {plural(groups.length, 'label is', 'labels are')} written more than one way
        </h3>
        <p className="t-meta font-display text-text-muted max-sm:hidden">
          Merging keeps the one people already use and moves everything onto it. Nothing loses its label.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {groups.map((group) => (
          <li key={group.key} className="flex items-center gap-2 rounded-xl border border-border/60 bg-surface p-2 pl-3 sm:gap-3 sm:p-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 overflow-hidden">
              {group.merge.map((tag) => (
                <span key={tag.id} title={`${tag.tickets + tag.tasks} in use`} className="flex opacity-70 line-through decoration-text-muted/60">
                  <LabelNameChip tag={tag} size="sm" />
                </span>
              ))}
              <ArrowRight className="size-4 shrink-0 text-text-muted" aria-label="becomes" />
              <LabelNameChip tag={group.keep} size="sm" />
            </div>
            {canMerge && (
              <Button
                variant="outline"
                size="sm"
                isLoading={busyKey === group.key}
                onClick={() => onMerge(group)}
                className="h-9 min-w-0 shrink-0 font-display font-semibold max-sm:h-11 sm:max-w-56"
                aria-label={`Merge into ${group.keep.name}`}
              >
                <Merge size={16} aria-hidden className="shrink-0" />
                <span className="sm:hidden">Merge</span>
                <span className="truncate max-sm:hidden">Merge into “{group.keep.name}”</span>
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
