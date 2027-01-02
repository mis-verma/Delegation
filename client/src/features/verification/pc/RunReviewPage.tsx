import { useLayoutEffect } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MoreButton } from '../../../components/detailActions';
import { openAtTop } from '../../../lib/placeMemory';
import { useIsPhone } from '../../../lib/useMediaQuery';
import { StandInNote } from '../../checklist/instance/StandInNote';
import { PhoneAvatar } from '../../tasks/phone/PhoneAvatar';
import { PhonePage } from '../../tasks/phone/PhonePage';
import { dayFromKey, dayText } from '../../../lib/dayText';
import { pickDefaults, runCorrectionItems, type SendBackPayload } from '../correctionItems';
import type { ItemRemark } from '../decisionRequests';
import { problemsText } from '../queue/queueWork';
import { ReviewPaneFooter, ReviewRows } from '../ReviewPane';
import type { RunWork } from '../review/checklistGroups';
import { sentText } from '../review/RunRow';
import { RUN_STATUS } from '../review/runStatus';
import { ScoreText } from '../review/ScoreText';
import { useQueueShortcuts } from '../useQueueShortcuts';
import { useReviewDraft } from '../useReviewDraft';
import { WaitedText } from './WaitedText';
import { CARD_CLASS } from '@/components/card';

interface RunReviewPageProps {
  work: RunWork;
  /** Every checklist this person has waiting, the open one included. */
  fromPerson: readonly RunWork[];
  now: number;
  onOpen: (work: RunWork) => void;
  onApprove: (work: RunWork, remarks?: ItemRemark[]) => void;
  onSendBack: (work: RunWork, payload: SendBackPayload) => void;
  onLeave: () => void;
}

const SamePerson = ({ work, fromPerson, onOpen }: Pick<RunReviewPageProps, 'work' | 'fromPerson' | 'onOpen'>) => (
  <nav aria-label={`Waiting from ${work.person}`} className="flex flex-col gap-1.5 lg:sticky lg:top-4">
    <h2 className="flex items-baseline gap-1.5 px-1 t-meta font-display font-semibold text-text-secondary">
      From {work.person}
      <span className="font-medium tabular-nums text-text-light">{fromPerson.length}</span>
    </h2>
    <ul className={cn(CARD_CLASS, 'divide-y divide-border/50 overflow-clip')}>
      {fromPerson.map((other) => {
        const on = other.id === work.id;
        return (
          <li key={other.id}>
            <button
              type="button"
              aria-current={on || undefined}
              onClick={() => onOpen(other)}
              className={cn(
                'flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40',
                on ? 'bg-primary-100/70 dark:bg-primary-500/20' : 'pointer-fine:hover:bg-surface-hover/60',
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="line-clamp-2 t-card font-display font-semibold break-words text-text">{other.title}</span>
                <span className="t-meta text-text-muted">
                  {dayText(dayFromKey(other.row.dayKey))}
                  {other.problems > 0 && <> · <b className="font-semibold text-alert dark:text-danger">{problemsText(other.problems)}</b></>}
                </span>
              </span>
              <ScoreText score={other.score} />
            </button>
          </li>
        );
      })}
    </ul>
  </nav>
);

/** One sent-in checklist on a page of its own, with the person's other waiting checklists beside it on a wide screen. */
export const RunReviewPage = ({ work, fromPerson, now, onOpen, onApprove, onSendBack, onLeave }: RunReviewPageProps) => {
  const { row, person } = work;
  const { instance, storeName, deptName } = row;
  const isPhone = useIsPhone();
  const navigate = useNavigate();
  useLayoutEffect(() => { if (!isPhone) openAtTop(); }, [isPhone]);
  const draft = useReviewDraft(row.id);

  const startSendBack = () => draft.startWith(runCorrectionItems(instance.items).filter((item) => item.problems.length > 0).map((item) => [item.id, pickDefaults(item)]));
  useQueueShortcuts({
    enabled: !isPhone,
    sheetOpen: true,
    onNext: () => {},
    onPrevious: () => {},
    onApprove: () => { if (draft.pickedIds.length === 0) onApprove(work); },
    onSendBack: startSendBack,
    onOpen: () => {},
    onClose: onLeave,
    onHelp: () => {},
  });

  const sent = `sent ${sentText(row, now).replace('Today', 'today')}`;
  const menu = <MoreButton title={instance.title} items={[{ label: 'Open the full checklist', icon: ExternalLink, onClick: () => void navigate(`/checklists/${row.id}`, { viewTransition: true }) }]} />;
  const footer = (
    <ReviewPaneFooter
      row={row}
      draft={draft}
      showKeys={!isPhone}
      onApprove={(_, remarks) => onApprove(work, remarks)}
      onSendBack={(_, payload) => onSendBack(work, payload)}
    />
  );
  const head = (
    <div className="flex items-center gap-3 bg-surface px-4 py-3 sm:px-5 sm:py-4">
      <PhoneAvatar name={instance.submittedByName ?? row.assigneeNames[0]} status={RUN_STATUS.waiting} />
      <div className="flex min-w-0 flex-1 flex-col">
        <h2 className="text-base font-display font-semibold break-words text-text sm:t-section">{isPhone ? person : instance.title}</h2>
        <p className="t-meta text-text-muted">{(isPhone ? [storeName, sent] : [person, storeName, deptName, sent]).filter(Boolean).join(' · ')}</p>
        <WaitedText since={work.since} now={now} />
        <StandInNote instance={instance} />
      </div>
      {!isPhone && menu}
    </div>
  );

  if (isPhone) {
    return (
      <PhonePage flush title={instance.title} description={`${person}, ${sent}`} leave="back" onLeave={onLeave} action={menu} footer={footer}>
        <div className="divide-y divide-border/50 bg-surface">
          {head}
          <ReviewRows row={row} draft={draft} />
        </div>
      </PhonePage>
    );
  }

  const several = fromPerson.length > 1;
  return (
    <>
      <div className="relative flex min-h-15 items-center before:absolute before:inset-y-0 before:-inset-x-[100vmax] before:-z-10 before:border-b before:border-border/60 before:bg-surface before:content-[''] max-md:hidden">
        <button type="button" onClick={onLeave} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg pr-3 text-sm font-display font-semibold text-text outline-none hover:text-primary-600 focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:hover:text-primary-300">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to list
        </button>
      </div>
      <div className={cn('flex flex-col gap-4', several && 'lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-5')}>
        {several && <SamePerson work={work} fromPerson={fromPerson} onOpen={onOpen} />}
        <section aria-label={`Review ${instance.title}`} className={cn(CARD_CLASS, 'min-w-0 divide-y divide-border/50 *:first:rounded-t-2xl')}>
          {head}
          <ReviewRows row={row} draft={draft} />
          <div className="app-bottom-chrome sticky bottom-0 z-10 rounded-b-2xl bg-surface p-4">{footer}</div>
        </section>
      </div>
    </>
  );
};
