import { KeyDates } from './KeyDates';
import { AlertTriangle, ClipboardCheck, Clock, Eye, ShieldCheck, Store, User, type LucideIcon } from 'lucide-react';
import { memo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { ENTITY_CARD_CLASS } from '../../../components';
import {
  complianceToneClass,
  formatDueShort,
  getInstanceView,
  instanceProgressToneClass,
  isFlaggedAnswer,
  isNotOpenYet,
  runCadenceLabel, formatPeriodSpan, splitRunTitle } from '../checklistDisplay';
import { useAuth } from '../../../context/AuthContext';
import { formatDayTime } from '../../../lib/dateFormat';
import { useSharedNow } from '../../../lib/useSharedNow';
import { LateWindowOverlay } from './LateWindowOverlay';
import { SubmissionPreviewDialog } from './SubmissionPreviewDialog';
import { AdminRunActionsDialog } from './AdminRunActionsDialog';
import { RunStatusChips } from './RunStatusChips';
import { revokeMsLeft } from './revokeWindow';
import { isPointsScored } from '../pointsScore';
import { isDatedRecurrence } from '../recurrenceRegistry';
import type { ChecklistInstance } from '../../../api/checklistInstances';

const Metric = ({ label, value, sub, pct, bar, text }: { label: string; value: string; sub?: string; pct: number; bar: string; text: string }) => (
  <div className="flex min-w-0 flex-col gap-1">
    <div className="flex items-baseline justify-between gap-2">
      <span className="t-meta font-medium text-text-muted">{label}</span>
      <span className="flex items-baseline gap-1 tabular-nums">
        <span className={cn('t-meta font-display font-bold', text)}>{value}</span>
        {sub && <span className="t-meta text-text-muted">{sub}</span>}
      </span>
    </div>
    <span className="h-1 w-full overflow-hidden rounded-full bg-surface-hover" aria-hidden="true">
      <span className={cn('block h-full rounded-full transition-[width] duration-500 ease-out', bar)} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </span>
  </div>
);

const complianceBar = (v: number) => (v >= 90 ? 'bg-success' : v >= 70 ? 'bg-warning' : 'bg-danger');

interface ChecklistInstanceCardProps {
  instance: ChecklistInstance;
  /** Whose run it is. Team views pass it; a person's own list leaves it out. */
  assignees?: string;
  storeName?: string;
}

const Fact = ({ icon: Icon, tone, children }: { icon: LucideIcon; tone?: string; children: ReactNode }) => (
  <span className={cn('flex min-w-0 items-center gap-1.5', tone)}>
    <Icon className={cn('size-3.5 shrink-0', tone ?? 'text-text-muted')} aria-hidden="true" />
    <span className="min-w-0 truncate">{children}</span>
  </span>
);

export const ChecklistInstanceCard = memo(({ instance, assignees, storeName }: ChecklistInstanceCardProps) => {
  const now = useSharedNow();
  const view = getInstanceView(instance, now);
  const { done, total, progress, isComplete, overdue, compliance, inLateWindow, closed, closedAt } = view;
  const notOpenYet = isNotOpenYet(view);
  const isAudit = isPointsScored(instance);
  const titleParts = splitRunTitle(instance.title);
  const due = formatDueShort(instance);
  // Only where someone is checking the work: the person filling it already sees each answer.
  const flagged = assignees === undefined ? 0 : instance.items.filter((item) => !item.isNotApplicable && item.isDone && isFlaggedAnswer(item)).length;
  const { user } = useAuth();
  const [previewOpen, setPreviewOpen] = useState(false);
  const isAdmin = user?.role === 'ADMIN';
  const isAdminOrPC = isAdmin || user?.role === 'PC';
  const isSubmitter = !!user && instance.submittedBy === user.id;
  const submittedRun = !!instance.submittedAt && (instance.verificationStatus === 'PENDING_APPROVAL' || instance.verificationStatus === 'APPROVED');
  const canPreview = !!user && submittedRun && (isAdmin || isSubmitter || instance.assigneeIds.includes(user.id));
  const submitterCanChange = isSubmitter && instance.verificationStatus === 'PENDING_APPROVAL' && revokeMsLeft(instance.submittedAt, now) > 0;
  const showAdminDialog = isAdmin && !isSubmitter;
  const canChange = showAdminDialog || submitterCanChange;
  const doneByOthers = (() => {
    // Only on a person's own list: a team view is not asking the reader to fill anything.
    if (assignees !== undefined || !isComplete || !user) return null;
    const names = new Map<string, string>();
    for (const item of instance.items) {
      if (item.completedBy === user.id) return null;
      if (item.completedBy && item.completedByName) names.set(item.completedBy, item.completedByName);
    }
    return names.size ? [...names.values()].slice(0, 2).join(' and ') : null;
  })();

  return (
    <div className="relative h-full">
    <Link
      viewTransition
      to={`/checklists/${instance.id}`}
      className={cn(ENTITY_CARD_CLASS, 'relative h-full justify-start gap-3 p-3 sm:p-4 active:bg-surface-hover/50 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30 [-webkit-tap-highlight-color:transparent]', (inLateWindow || closed) && 'border-danger/40 hover:border-danger/70')}
    >
      {/* The preview button sits over this row's right end, so the row leaves room for it. */}
      <div className={cn('flex min-h-7 items-center justify-between gap-2', canPreview && 'sm:pr-9 sm:pointer-coarse:pr-11')}>
        <span className="flex shrink-0 items-center gap-1.5 t-meta font-medium text-text-muted">
          {isAudit && <ClipboardCheck className="size-3.5 shrink-0 text-primary-600 dark:text-primary-300" aria-hidden />}
          <span className={cn(isAudit && 'font-semibold text-primary-700 dark:text-primary-300')}>{runCadenceLabel(instance)}</span>{!isDatedRecurrence(instance.recurrence) && <> · {formatPeriodSpan(instance, true)}</>}
        </span>
        <span className="flex min-w-0 flex-wrap items-center justify-end gap-1.5"><RunStatusChips instance={instance} now={now} /></span>
      </div>

      {inLateWindow && <LateWindowOverlay instance={instance} now={now} />}

      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="flex flex-col gap-0.5">
          <span className="t-card font-display font-semibold text-text leading-snug line-clamp-2">{titleParts.name}</span>
          {titleParts.place && <span className="t-meta font-medium text-text-secondary leading-snug line-clamp-1" title={titleParts.place}>{titleParts.place}</span>}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 t-meta font-medium text-text-secondary">
          {storeName && <Fact icon={Store}>{storeName}</Fact>}
          {assignees && <Fact icon={User}>{assignees}</Fact>}
          {flagged > 0 && <Fact icon={AlertTriangle} tone="text-danger">{flagged} flagged {flagged === 1 ? 'answer' : 'answers'}</Fact>}
          {closed && closedAt ? <Fact icon={Clock}>Closed {closedAt}</Fact> : !isComplete && due && !notOpenYet && <Fact icon={Clock}>{isDatedRecurrence(instance.recurrence) ? 'By' : 'Due'} {due}</Fact>}
          {instance.verificationStatus === 'APPROVED' && instance.verifiedAt && isAdminOrPC && <Fact icon={ShieldCheck}>Verified {formatDayTime(new Date(instance.verifiedAt))}</Fact>}
        </div>
        <KeyDates instance={instance} />
      </div>

      {doneByOthers && (
        <p className="t-meta font-medium text-text-muted">Done by {doneByOthers}. You do not need to fill it.</p>
      )}

      {notOpenYet ? (
        <p className="mt-auto border-t border-border/50 pt-2.5 t-meta font-medium text-text-muted">
          {total} {total === 1 ? 'question' : 'questions'} · not open yet
        </p>
      ) : (
      <div className={cn('mt-auto grid gap-4 border-t border-border/50 pt-2.5', compliance !== null && 'grid-cols-2')}>
        <Metric
          label="Done"
          value={`${progress}%`}
          sub={total > 0 ? `${done}/${total}` : undefined}
          pct={progress}
          bar={overdue ? 'bg-danger' : isComplete ? 'bg-success' : 'bg-linear-to-r from-primary-400 to-primary-600'}
          text={instanceProgressToneClass(overdue, isComplete)}
        />
        {compliance !== null && (
          <Metric label="Compliance" value={`${compliance}%`} pct={compliance} bar={complianceBar(compliance)} text={complianceToneClass(compliance)} />
        )}
      </div>
      )}
    </Link>
    {canPreview && (
      <button
        type="button"
        onClick={() => setPreviewOpen(true)}
        aria-label={`Preview submitted answers: ${instance.title}${canChange ? '. Actions available' : ''}`}
        title={canChange ? (showAdminDialog ? 'Preview. Revoke or send questions back' : 'Preview. You can still take it back or correct it') : 'Preview what was submitted'}
        className="absolute right-3 top-3 hidden size-9 cursor-pointer sm:flex items-center justify-center rounded-full border border-border/60 bg-surface/90 text-text-muted outline-none backdrop-blur-sm transition-[color,background-color,border-color,transform] duration-150 ease-out hover:border-primary-500/40 hover:bg-primary-500/[0.06] hover:text-primary-700 focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-95 pointer-coarse:size-11 dark:hover:text-primary-300"
      >
        <Eye size={16} aria-hidden />
        {canChange && <span className="absolute right-0 top-0 size-2.5 rounded-full border-2 border-surface bg-status-progress" aria-hidden />}
      </button>
    )}
    {previewOpen && canPreview && (showAdminDialog
      ? <AdminRunActionsDialog instance={instance} onClose={() => setPreviewOpen(false)} />
      : <SubmissionPreviewDialog instance={instance} now={now} canRevoke={isSubmitter} onClose={() => setPreviewOpen(false)} />)}
    </div>
  );
});
ChecklistInstanceCard.displayName = 'ChecklistInstanceCard';
