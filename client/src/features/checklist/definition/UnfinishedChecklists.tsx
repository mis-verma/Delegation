import { Pencil, Trash2 } from 'lucide-react';
import { StatePill } from '../../../components';
import { TD_CLASS, TD_STICKY_CLASS, TR_CLASS, NUM_CLASS, FIRST_COL_WIDTH_CLASS } from '../../../components/dataTable';
import { cn } from '@/lib/utils';
import type { Draft } from '../../../api/drafts';
import { formatRelativeTime } from '../../dashboard/dashboardDisplay';
import { useAskDeleteDraft } from '../../drafts/useAskDeleteDraft';
import { plural } from '../checklistDisplay';
import { CHECKLIST_CARD_ACTION_CLASS, CHECKLIST_CARD_CLASS, CHECKLIST_CARD_TITLE_CLASS, CHECKLIST_DRAFT_CARD, onCardPress } from './checklistCard';
import { RepeatChip } from './RepeatChip';
import { cardName } from './list/cardName';
import { draftSummary } from './list/draftSummary';
import { storesLabel } from './list/storesLabel';
import { compactScheduleLabel, longScheduleLabel } from './scheduleLabel';

interface UnfinishedProps {
  drafts: readonly Draft[];
  storeNames: ReadonlyMap<string, string>;
  onOpen: (draftId: string) => void;
}

const savedAgo = (draft: Draft) => formatRelativeTime(draft.updatedAt).replace('Just now', 'just now');

const NotFinishedPill = ({ iconOnly, className }: { iconOnly?: boolean; className?: string }) => <StatePill tone="draft" label="Not finished" iconOnly={iconOnly} className={className} />;

const ContinueButton = ({ title, onClick }: { title: string; onClick: () => void }) => (
  <button type="button" aria-label={`Continue ${title}`} onClick={onClick} className={CHECKLIST_CARD_ACTION_CLASS}>
    <Pencil size={16} aria-hidden />
    Continue
  </button>
);

const DeleteButton = ({ title, onClick }: { title: string; onClick: () => void }) => (
  <button
    type="button"
    aria-label={`Delete ${title}`}
    onClick={onClick}
    className="relative z-10 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 hover:bg-surface-hover hover:text-danger focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:size-9 pointer-coarse:size-11"
  >
    <Trash2 size={16} aria-hidden />
  </button>
);

/** Checklists kept with Save draft, as cards beside the ones already made. */
export const UnfinishedCards = ({ drafts, storeNames, onOpen }: UnfinishedProps) => {
  const askDelete = useAskDeleteDraft('CHECKLIST');
  return drafts.map((draft) => {
    const { schedule, storeIds, questionCount } = draftSummary(draft);
    const open = () => onOpen(draft.id);
    const about = `${storesLabel(storeIds, storeNames)}, ${plural(questionCount, 'question')}`;
    return (
      <li key={draft.id} onClick={onCardPress(open)} className={cn(CHECKLIST_CARD_CLASS, CHECKLIST_DRAFT_CARD.card)}>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-none">
          <div className={cn('flex items-center gap-2 sm:min-h-6 sm:pr-6', CHECKLIST_DRAFT_CARD.top)}>
            <RepeatChip schedule={schedule} />
            <NotFinishedPill iconOnly className="h-6" />
          </div>
          <button type="button" onClick={open} title={draft.title} aria-label={draft.title} data-card-open data-view-key={draft.id} className={cn(CHECKLIST_CARD_TITLE_CLASS, 'text-text')}>{cardName(draft.title, schedule.recurrence)}</button>
          <span className="t-meta text-text-muted sm:hidden">{about}</span>
        </div>
        <div className={cn('flex shrink-0 items-center gap-2 sm:@container sm:mt-auto sm:min-h-6', CHECKLIST_DRAFT_CARD.foot)}>
          <ContinueButton title={draft.title} onClick={open} />
          <span title={about} className="ml-auto min-w-0 truncate t-meta text-text-muted"><span className="sm:hidden sm:@min-[14rem]:inline">Saved </span>{savedAgo(draft)}</span>
        </div>
        <span className={cn('z-10 flex sm:absolute sm:right-0.5 sm:top-1.5 sm:pointer-coarse:top-0.5', CHECKLIST_DRAFT_CARD.corner)}><DeleteButton title={draft.title} onClick={() => void askDelete(draft)} /></span>
      </li>
    );
  });
};

/** The same checklists as rows of the table view. */
export const UnfinishedRows = ({ drafts, storeNames, onOpen }: UnfinishedProps) => {
  const askDelete = useAskDeleteDraft('CHECKLIST');
  return drafts.map((draft) => {
    const { schedule, storeIds, questionCount } = draftSummary(draft);
    const open = () => onOpen(draft.id);
    return (
      <tr key={draft.id} className={cn(TR_CLASS, 'cursor-default transition-colors duration-150 hover:bg-surface-hover/60 even:bg-surface-hover/30')}>
        <td className={cn(TD_CLASS, TD_STICKY_CLASS, FIRST_COL_WIDTH_CLASS)}>
          <button
            type="button"
            onClick={open}
            title={draft.title}
            data-view-key={draft.id}
            className="min-w-0 cursor-pointer break-words text-left text-sm font-display font-bold leading-snug text-text outline-none line-clamp-2 focus-visible:ring-2 focus-visible:ring-primary-500/40"
          >
            {draft.title}
          </button>
        </td>
        <td title={longScheduleLabel(schedule)} className={cn(TD_CLASS, 'whitespace-nowrap')}>{compactScheduleLabel(schedule)}</td>
        <td className={cn(TD_CLASS, 'whitespace-nowrap')}>{storesLabel(storeIds, storeNames)}</td>
        <td className={cn(TD_CLASS, NUM_CLASS)}>{questionCount}</td>
        <td className={TD_CLASS}><ContinueButton title={draft.title} onClick={open} /></td>
        <td className={TD_CLASS}><NotFinishedPill /></td>
        <td className={cn(TD_CLASS, 'whitespace-nowrap text-right text-text-muted')}>Saved {savedAgo(draft)}</td>
        <td className={TD_CLASS}><div className="flex justify-end"><DeleteButton title={draft.title} onClick={() => void askDelete(draft)} /></div></td>
      </tr>
    );
  });
};
