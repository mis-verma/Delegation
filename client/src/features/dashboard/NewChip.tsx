import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Modal } from '../../components/modal/Modal';
import { rememberDashboardOrigin } from '../../lib/dashboardOrigin';
import { timeAgo } from '../../lib/ticketProgress';
import { useSharedNow } from '../../lib/useSharedNow';
import { splitRunTitle } from '../checklist/checklistDisplay';
import { useRunScores } from './useRunScores';
import type { NewItem } from './newGiven';

const SHOWN = 5;

/**
 * The New chip. Tap it to see what is new and jump straight to it. The list opens in the shared
 * Modal, a bottom sheet on phones and a centred dialog from 640px up, so it never covers the card it belongs to.
 * Each row is numbered, names the item (place on its own line), says what changed and when, and shows the
 * run's score on the right when it is a checklist.
 */
export const NewChip = ({ items, label, moreHref }: { items: NewItem[]; label: string; moreHref: string }) => {
  const [open, setOpen] = useState(false);
  const now = useSharedNow();
  const shown = items.slice(0, SHOWN);
  const extra = items.length - SHOWN;
  const runIds = useMemo(() => items.slice(0, SHOWN).flatMap((i) => (i.runId ? [i.runId] : [])), [items]);
  const scores = useRunScores(runIds, open);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${items.length} new for you in ${label}. Show them`}
        aria-haspopup="dialog"
        className="pointer-events-auto relative z-10 inline-flex h-6 shrink-0 animate-in cursor-pointer items-center gap-1.5 rounded-lg border border-border/60 bg-surface px-2 t-meta font-display font-semibold leading-none tabular-nums text-text outline-none transition-[border-color,scale] duration-150 ease-out fade-in zoom-in-95 hover:border-border-hover active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-primary-500/40 motion-reduce:animate-none pointer-coarse:h-7"
      >
        <span className="size-2 rounded-full bg-success-strong" aria-hidden="true" />
        New {items.length}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title={`New in ${label}`}
        description={`${items.length} waiting for you. Tap one to open it.`}
        bodyClassName="gap-2 pt-3"
      >
        <ol className="flex flex-col gap-2">
          {shown.map((item, index) => {
            const { name, place } = splitRunTitle(item.title);
            const score = item.runId ? scores.get(item.runId) : undefined;
            return (
              <li key={item.id}>
                <Link
                  to={item.href}
                  viewTransition
                  onClick={() => { rememberDashboardOrigin(item.href); setOpen(false); }}
                  aria-label={`${index + 1}. ${item.title}. ${item.detail}${score ? `. ${score.label} ${score.value}` : ''}`}
                  className="flex min-h-14 items-center gap-3 rounded-xl border border-border/60 bg-surface px-3 py-2.5 outline-none transition-colors duration-150 ease-out hover:border-primary-500/40 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985]"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-500/10 t-meta font-display font-bold tabular-nums text-primary-700 dark:bg-primary-500/15 dark:text-primary-200" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="line-clamp-2 t-card font-display font-semibold leading-snug text-text">{name}</span>
                    {place && <span className="truncate t-meta font-medium text-text-secondary" title={place}>{place}</span>}
                    <span className="line-clamp-2 t-meta text-text-muted">
                      {item.detail}
                      {item.at && <span className="text-text-light"> · {timeAgo(item.at, now)}</span>}
                    </span>
                  </span>
                  {score ? (
                    <span className="flex w-14 shrink-0 flex-col items-end gap-0.5 text-right" aria-hidden="true">
                      <span className={cn('t-stat font-display font-bold leading-none tabular-nums', score.tone)}>{score.value}</span>
                      <span className="t-meta text-text-muted">{score.label}</span>
                    </span>
                  ) : (
                    <ChevronRight size={16} className="shrink-0 text-text-light" aria-hidden="true" />
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
        {extra > 0 && (
          <Link
            to={moreHref}
            viewTransition
            onClick={() => { rememberDashboardOrigin(moreHref); setOpen(false); }}
            className="flex min-h-11 items-center justify-center rounded-xl t-meta font-display font-semibold text-primary-700 outline-none transition-colors duration-150 ease-out hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:text-primary-300"
          >
            See {extra} more
          </Link>
        )}
      </Modal>
    </>
  );
};
