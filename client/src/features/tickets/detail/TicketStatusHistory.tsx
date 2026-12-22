import { useState } from 'react';
import { ChevronDown, ChevronUp, History } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PhotoTile } from '../../../components/thumbImage';
import { CountBadge } from '../../../components/countBadge';
import { TONE } from '../../../components/activityTimeline/activityTones';
import { useSharedNow } from '../../../lib/useSharedNow';
import { timeAgo } from '../../../lib/ticketProgress';
import { formatDayYearTime } from '../../../lib/dateFormat';
import { ROLE_LABEL } from '../../admin/roleBadge';
import type { Role } from '../../../api/auth';
import type { Ticket } from '../../../api/ticket';
import { UPLOADS_BASE, DETAIL_SECTION_HEADING, DETAIL_SECTION_TILE } from './detailConstants';
import { historySteps, type HistoryStep } from './historySteps';

interface TicketStatusHistoryProps {
  ticket: Ticket;
  departmentName?: string;
  onPreview: (url: string, group?: string[]) => void;
}

const VISIBLE_STEPS = 4;

const byLine = ({ who, whoNote }: HistoryStep) => {
  if (!who) return whoNote ?? null;
  const name = `${who.firstName} ${who.lastName ?? ''}`.trim();
  const role = who.role ? ROLE_LABEL[who.role as Role] : null;
  return role ? `${name} · ${role}` : name;
};

export const TicketStatusHistory = ({ ticket, departmentName, onPreview }: TicketStatusHistoryProps) => {
  const now = useSharedNow();
  const [showAll, setShowAll] = useState(false);
  const steps = historySteps(ticket, departmentName);
  const hidden = steps.length - VISIBLE_STEPS;
  // One hidden step is not worth a tap.
  const collapsible = hidden > 1;
  const shown = collapsible && !showAll ? steps.slice(0, VISIBLE_STEPS) : steps;

  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h3 className={DETAIL_SECTION_HEADING}>
        <span className={DETAIL_SECTION_TILE} aria-hidden="true"><History size={14} strokeWidth={2.25} /></span>
        Status history
        <CountBadge count={steps.length} max={99} label={`${steps.length} steps`} />
      </h3>

      <ol className="flex flex-col">
        {shown.map((step, i) => {
          const Icon = step.icon;
          const latest = i === 0;
          const by = byLine(step);
          const group = (step.photos ?? []).map((p) => `${UPLOADS_BASE}${p.url}`);
          return (
            <li key={step.id} className="group/step relative flex gap-3 pb-4 last:pb-0">
              <span className="absolute bottom-0 left-[13px] top-8 w-0.5 rounded-full bg-border group-last/step:hidden" aria-hidden="true" />
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full',
                  step.pending ? 'border border-primary-500/50 text-primary-600 dark:text-primary-300' : cn('text-white', TONE[step.tone]),
                )}
                aria-hidden="true"
              >
                <Icon size={14} strokeWidth={2.5} />
              </span>

              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex flex-col">
                  <div className="flex min-h-7 items-center justify-between gap-3">
                    <p className={cn('min-w-0 text-sm font-display', latest ? 'font-bold text-text' : 'font-semibold text-text-secondary')}>{step.label}</p>
                    {step.at && (
                      <time dateTime={step.at} title={formatDayYearTime(new Date(step.at))} className="shrink-0 t-meta text-text-muted tabular-nums">
                        {timeAgo(step.at, now)}
                      </time>
                    )}
                  </div>
                  {by && <p className="t-meta text-text-muted">{by}</p>}
                </div>

                {step.remark && (
                  <p className="self-start rounded-lg bg-surface-hover/60 px-2.5 py-1.5 text-sm leading-relaxed text-text-secondary whitespace-pre-wrap break-words">
                    {step.remark}
                  </p>
                )}

                {step.photos && step.photos.length > 0 && (
                  <div className="grid grid-cols-[repeat(auto-fill,3.5rem)] gap-1.5">
                    {step.photos.map((photo, n) => (
                      <PhotoTile
                        key={photo.id}
                        src={group[n]!}
                        alt={`proof photo ${n + 1} of ${group.length}`}
                        live={photo.captureMethod === 'LIVE'}
                        onOpen={() => onPreview(group[n]!, group)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {collapsible && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="inline-flex h-9 cursor-pointer items-center gap-1 self-start rounded-lg px-2 t-meta font-display font-semibold text-primary-700 outline-none transition-colors duration-150 hover:bg-primary-500/10 focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:text-primary-300 pointer-coarse:h-11"
        >
          {showAll ? 'Show less' : `Show ${hidden} earlier steps`}
          {showAll ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </button>
      )}
    </section>
  );
};
