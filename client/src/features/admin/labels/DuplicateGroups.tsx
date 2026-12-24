import { ArrowRight, Merge } from 'lucide-react';
import { Button, TagChip } from '../../../components';
import type { TagDuplicateGroup } from '../../../api/tags';
import { plural, usageText } from './labelUsage';

interface DuplicateGroupsProps {
  groups: readonly TagDuplicateGroup[];
  busyKey: string | null;
  canMerge: boolean;
  onMerge: (group: TagDuplicateGroup) => void;
}

export const DuplicateGroups = ({ groups, busyKey, canMerge, onMerge }: DuplicateGroupsProps) => {
  if (groups.length === 0) return null;
  return (
    <section aria-label="Labels that look like the same thing" className="overflow-hidden rounded-2xl border border-border/60 bg-surface">
      <div className="flex items-center gap-3 p-3 sm:px-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-danger text-white" aria-hidden>
          <Merge className="size-4" />
        </span>
        <div className="flex min-w-0 flex-col">
          <h3 className="t-section font-display font-bold text-text">{plural(groups.length, 'label is', 'labels are')} spelled more than one way</h3>
          <p className="t-meta text-text-muted max-sm:hidden">Merging moves everything onto the one people use most.</p>
        </div>
      </div>
      <ul className="flex flex-col divide-y divide-border/60 border-t border-border/60">
        {groups.map((group) => (
          <li key={group.key} className="flex items-center gap-3 px-3 py-2 sm:px-4">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {group.merge.map((tag) => (
                <span key={tag.id} title={usageText(tag)} className="flex min-w-0 line-through decoration-text-muted">
                  <TagChip tag={tag} className="max-w-full" />
                </span>
              ))}
              <ArrowRight className="size-4 shrink-0 text-text-muted" aria-label="becomes" />
              <TagChip tag={group.keep} className="max-w-full" />
            </div>
            {canMerge && (
              <Button
                variant="outline"
                size="sm"
                isLoading={busyKey === group.key}
                onClick={() => onMerge(group)}
                className="h-9 shrink-0 font-display font-semibold pointer-coarse:h-11"
                aria-label={`Merge into ${group.keep.name}`}
              >
                Merge
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
