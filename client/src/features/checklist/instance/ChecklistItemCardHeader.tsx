import type { ReactNode } from 'react';
import { useContext } from 'react';
import { AlertTriangle, CornerUpLeft, Flag, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconChip } from '../../../components';
import { ChecklistItemIconTile } from './ChecklistItemIconTile';
import { ICON_WINDOW_CLASS } from './iconWindow';
import { ITEM_TYPE_ICON, itemRequirementBadges } from './checklistItemIcon';
import { formatDateTime, isFlaggedAnswer } from '../checklistDisplay';
import { useCanReopen } from './useCanReopen';
import { photoTimeText } from './answerTimes';
import { AuditRunContext, ItemNumberContext } from './itemNumber';
import { lostMarks } from '../pointsScore';
import { ItemMark } from './ItemMark';
import { useAuth } from '../../../context/AuthContext';
import type { ChecklistInstanceItem } from '../../../api/checklistInstances';

interface ChecklistItemCardHeaderProps {
  item: ChecklistInstanceItem;
  interactive: boolean;
  onReopen?: () => void;
  reopenPending?: boolean;
  subtitle?: ReactNode;
  hidePhotoBadge?: boolean;
}

export const ChecklistItemCardHeader = ({ item, interactive, onReopen, reopenPending, subtitle, hidePhotoBadge }: ChecklistItemCardHeaderProps) => {
  const canReopen = useCanReopen();
  const number = useContext(ItemNumberContext);
  const audit = useContext(AuditRunContext);
  const { user } = useAuth();
  const by = item.completedByName ? ` by ${item.completedBy === user?.id ? 'you' : item.completedByName}` : '';
  // PC and Admin see both times on every screen: a photo can come well after the answer.
  const isVerifier = user?.role === 'ADMIN' || user?.role === 'PC';
  const photoTime = isVerifier && item.isDone ? photoTimeText(item) : null;
  const requirementBadges = itemRequirementBadges(item).filter((badge) => !hidePhotoBadge || badge.label === 'Can mark N/A');
  return (
    <div className="flex items-start gap-3">
      <ChecklistItemIconTile icon={ITEM_TYPE_ICON[item.itemType]} done={item.isDone} number={number} cut={audit && lostMarks(item)} />
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <p className="text-sm sm:t-card font-display font-semibold leading-snug text-text break-words">{item.label}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {item.isCritical && (
            <IconChip icon={Flag} tone="bg-alert" label="Critical" title={audit ? 'Critical question' : 'Critical question: a bad answer counts double against compliance'} iconOnlyOnMobile className={ICON_WINDOW_CLASS} />
          )}
          {!item.isDone && item.sendBackNote && <IconChip icon={CornerUpLeft} tone="bg-alert" label="Sent back" iconOnlyOnMobile className={ICON_WINDOW_CLASS} />}
          {!audit && item.isDone && isFlaggedAnswer(item) && !interactive && <IconChip icon={AlertTriangle} tone="bg-gold-deep" label="Flagged" iconOnlyOnMobile className={ICON_WINDOW_CLASS} />}
          {!item.isDone && requirementBadges.map((badge) => (
            <IconChip key={badge.label} icon={badge.icon} tone={badge.tone} label={badge.label} title={badge.title} iconOnlyOnMobile className={badge.label === 'Can mark N/A' ? `${ICON_WINDOW_CLASS} max-sm:hidden` : ICON_WINDOW_CLASS} />
          ))}
        </div>
        {subtitle}
        {item.isDone && item.completedAt && (
          <p className={cn('t-meta text-text-muted font-display', !isVerifier && 'hidden sm:block')}>
            {item.booleanAnswer ? 'Answered' : 'Completed'} {formatDateTime(item.completedAt)}{by}{photoTime && <> · <span className="text-text-secondary">{photoTime}</span></>}
          </p>
        )}
      </div>
      <ItemMark item={item} detailed />
      {interactive && item.isDone && onReopen && canReopen && (
        <button
          type="button"
          onClick={onReopen}
          disabled={reopenPending}
          className="shrink-0 flex items-center justify-center size-11 sm:size-8 pointer-coarse:size-11 rounded-md text-text-light hover:text-warning hover:bg-warning/10 transition-colors cursor-pointer disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-warning/50"
          aria-label={`Clear the answer: ${item.label}`}
          title="Clear this answer to answer it again"
        >
          <RotateCcw className="size-4" />
        </button>
      )}
    </div>
  );
};
