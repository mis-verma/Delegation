import { memo } from 'react';
import { ChevronRight } from 'lucide-react';
import { ImportCheck, ImportIssue, ImportNote, ImportPickBar } from '../../../../components/importDialog';
import { cn } from '@/lib/utils';
import { AnswerTypeSelect, ProofSelect } from './AnswerTypeControls';
import { describeGroup, groupChecks, groupProblems, type EditableGroup } from './createImportModel';
import type { ReviewActions } from './reviewActions';

type Stores = readonly { id: string; name: string }[];

const moreText = (count: number) => (count > 1 ? ` (+${count - 1} more)` : '');

const GroupRow = memo(({ group, stores, active, actions, onOpen }: {
  group: EditableGroup; stores: Stores; active: boolean; actions: ReviewActions; onOpen: (key: string) => void;
}) => {
  const { when, where } = describeGroup(group, stores);
  const problems = group.excluded ? [] : groupProblems(group);
  const checks = group.excluded || problems.length ? [] : groupChecks(group);
  const name = group.name.trim() || 'Untitled checklist';
  return (
    <li
      className={cn(
        'flex items-start rounded-lg border bg-surface transition-colors duration-150 ease-out [contain-intrinsic-size:auto_5rem] [content-visibility:auto]',
        active ? 'border-primary-500 bg-primary-500/6 dark:bg-primary-500/12' : 'border-border hover:border-border-hover',
        !active && problems.length > 0 && 'border-danger/40',
      )}
    >
      <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
        <ImportCheck checked={!group.excluded} onChange={(on) => actions.updateGroup(group.key, { excluded: !on })} label={`Create ${name}`} />
      </label>
      <button
        type="button"
        onClick={() => onOpen(group.key)}
        aria-current={active || undefined}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg py-2.5 pr-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
      >
        <span className={cn('flex min-w-0 flex-1 flex-col gap-0.5', group.excluded && 'opacity-50')}>
          <span className="t-card font-display font-bold leading-snug text-text line-clamp-2">{name}</span>
          <span className="t-meta text-text-secondary">{when}</span>
          <span className="t-meta text-text-muted">{where}</span>
          {problems.length > 0 && <ImportIssue tone="fix">{problems[0]}{moreText(problems.length)}</ImportIssue>}
          {checks.length > 0 && <ImportIssue tone="check">{checks[0]}{moreText(checks.length)}</ImportIssue>}
        </span>
        <ChevronRight size={16} className="shrink-0 text-text-muted" aria-hidden />
      </button>
    </li>
  );
});
GroupRow.displayName = 'GroupRow';

interface CreateImportListProps {
  groups: EditableGroup[];
  warnings: string[];
  stores: Stores;
  activeKey: string | null;
  actions: ReviewActions;
  onOpen: (key: string) => void;
}

/** Every checklist found in the sheet: tick the ones to create, tap one to edit it. */
export const CreateImportList = ({ groups, warnings, stores, activeKey, actions, onOpen }: CreateImportListProps) => {
  const included = groups.filter((g) => !g.excluded);
  const questionCount = groups.reduce((n, g) => n + g.items.length, 0);
  const toFix = included.filter((g) => groupProblems(g).length > 0).length;
  return (
    <div className="flex flex-col gap-3">
      {warnings.map((w) => <ImportNote key={w}>{w}</ImportNote>)}
      <ImportPickBar
        picked={included.length}
        total={groups.length}
        issue={toFix > 0 ? { tone: 'fix', text: `${toFix} to fix` } : null}
        onPickAll={actions.includeAll}
      />
      <div role="group" aria-label="Change every question" className="flex flex-col gap-1.5">
        <span className="t-meta text-text-muted">Change all {questionCount} questions at once</span>
        <div className="grid grid-cols-2 gap-2">
          <AnswerTypeSelect onChange={(next) => actions.setAnswer(next, {})} label="Answer type for every question" placeholder="Answer type" />
          <ProofSelect onChange={(on) => actions.setProof(on, {})} label="Photo and remark for every question" placeholder="Photo + remark" />
        </div>
      </div>
      <ul aria-label="Checklists in your sheet" className="flex flex-col gap-2">
        {groups.map((g) => <GroupRow key={g.key} group={g} stores={stores} active={g.key === activeKey} actions={actions} onOpen={onOpen} />)}
      </ul>
    </div>
  );
};
