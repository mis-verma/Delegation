import { memo, useContext } from 'react';
import { Check, ChevronDown, Flag } from 'lucide-react';
import { ChecklistItemIconTile } from '../checklist/instance/ChecklistItemIconTile';
import { ITEM_TYPE_ICON } from '../checklist/instance/checklistItemIcon';
import { useAuth } from '../../context/AuthContext';
import { photoTimeText } from '../checklist/instance/answerTimes';
import { formatTimeOnly } from '../checklist/checklistDisplay';
import { AuditRunContext } from '../checklist/instance/itemNumber';
import { lostMarks } from '../checklist/pointsScore';
import { ItemMark } from '../checklist/instance/ItemMark';
import { shortAnswer } from './shortAnswer';
import type { ChecklistInstanceItem } from '../../api/checklistInstances';

interface PlainAnswerRowProps {
  item: ChecklistInstanceItem;
  number: number;
  /** The reviewer marked it as right, so the row says that in place of the answer. */
  looksRight: boolean;
  onOpen: (id: string) => void;
}

/** A question in one line: a good answer, or one already marked right. Opening it brings up the full question, to change it or send it back. */
export const PlainAnswerRow = memo(function PlainAnswerRow({ item, number, looksRight, onOpen }: PlainAnswerRowProps) {
  const { user } = useAuth();
  const audit = useContext(AuditRunContext);
  const photoTime = user?.role === 'ADMIN' || user?.role === 'PC' ? photoTimeText(item) : null;
  return (
    <button
      type="button"
      id={`item-${item.id}`}
      onClick={() => onOpen(item.id)}
      className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-border/60 bg-surface px-3 py-2 text-left outline-none transition-colors duration-150 ease-out hover:bg-surface-hover/60 focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:gap-3 sm:px-4 [-webkit-tap-highlight-color:transparent]"
    >
      <ChecklistItemIconTile icon={ITEM_TYPE_ICON[item.itemType]} done={item.isDone || item.isNotApplicable} number={number} cut={audit && lostMarks(item)} />
      <span className="min-w-0 flex-1 t-card text-text">
        {item.label}
        {item.isCritical && <Flag size={12} className="ml-1.5 inline align-baseline text-text-muted" aria-label="Critical question" />}
        {photoTime && item.completedAt && (
          <span className="block t-meta text-text-muted">Answered {formatTimeOnly(item.completedAt)} · {photoTime}</span>
        )}
      </span>
      <span className="flex max-w-[50%] shrink-0 items-center gap-1 break-words text-right t-card font-display font-semibold text-success">
        {looksRight && <Check size={16} aria-hidden className="shrink-0" />}
        {looksRight ? 'Looks right' : shortAnswer(item)}
      </span>
      <ItemMark item={item} />
      <ChevronDown size={16} aria-hidden className="shrink-0 text-text-light" />
    </button>
  );
});
