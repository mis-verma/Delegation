import { useLayoutEffect, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { Button } from '../../../components';
import { openAtTop } from '../../../lib/placeMemory';
import { useIsPhone } from '../../../lib/useMediaQuery';
import { PhoneEmpty } from '../../tasks/phone/PhoneEmpty';
import { PhoneListSection } from '../../tasks/phone/PhoneListRow';
import { BottomAction } from '../../workPage/BottomAction';
import type { SendBackPayload } from '../correctionItems';
import type { ChecklistCorrection } from '../decisionRequests';
import { FinishedWorkRow, type FinishedWork } from '../FinishedWorkRow';
import type { QueueWork } from '../queue/queueWork';
import { isOverDay, type HandIn, type TeamBox } from './pcQueue';
import { TextButton } from './TextButton';

interface TeamWorkProps {
  name: string;
  /** Nothing when its last work was just decided. */
  box: TeamBox | undefined;
  now: number;
  /** Says how far a bulk approval is, while one runs. */
  progressText: string | null;
  onApprove: (work: QueueWork) => void;
  onSendBack: (work: QueueWork, payload: SendBackPayload) => void;
  onApproveAll: (work: readonly HandIn[]) => void;
  onLeave: () => void;
}

const asFinished = (work: HandIn): FinishedWork =>
  (work.kind === 'ticket'
    ? { kind: 'ticket', id: work.id, title: work.title, since: work.since, ticket: work.ticket }
    : { kind: 'task', id: work.id, title: work.title, since: work.since, task: work.task });

const asPayload = (note: string, correction?: ChecklistCorrection): SendBackPayload => {
  const photoOnlyItemIds = correction?.photoOnlyItemIds ?? [];
  return { note, itemIds: [...(correction?.correctionItemIds ?? []), ...photoOnlyItemIds], photoOnlyItemIds };
};

const lateText = (work: readonly HandIn[], now: number) => {
  const late = work.filter((w) => isOverDay(w, now)).length;
  return late > 0 ? `· ${late} over a day` : '· none late';
};

/** The finished tickets and delegations of one team, decided one by one or several together. */
export const TeamWork = ({ name, box, now, progressText, onApprove, onSendBack, onApproveAll, onLeave }: TeamWorkProps) => {
  const isPhone = useIsPhone();
  useLayoutEffect(openAtTop, []);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const columns: { title: string; work: readonly HandIn[] }[] = box ? [{ title: 'Tickets', work: box.tickets }, { title: 'Delegations', work: box.delegations }].filter(({ work }) => work.length > 0) : [];
  const all = columns.flatMap(({ work }) => work);
  const chosen = all.filter((w) => picked.has(w.id));

  const toggle = (id: string) => setPicked((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const approveChosen = () => onApproveAll(chosen);

  const rowsOf = (work: readonly HandIn[]) => work.map((w) => (
    <FinishedWorkRow
      key={w.id}
      work={asFinished(w)}
      now={now}
      departmentName={null}
      select={isPhone ? undefined : { on: picked.has(w.id), onToggle: toggle }}
      onApprove={() => onApprove(w)}
      onSendBack={(_, __, note, correction) => onSendBack(w, asPayload(note, correction))}
    />
  ));

  return (
    <>
      <div className="flex items-center gap-3 max-sm:hidden">
        <Button variant="outline" size="sm" className="px-2.5 pointer-coarse:size-11" aria-label="Back to the queue" onClick={onLeave}><ArrowLeft aria-hidden="true" /></Button>
        <h2 className="min-w-0 truncate t-section font-display font-semibold text-text">{name}</h2>
        {all.length > 0 && (
          <div className="ml-auto flex items-center gap-4">
            <TextButton onClick={() => setPicked(chosen.length === all.length ? new Set() : new Set(all.map((w) => w.id)))}>
              {chosen.length === all.length ? 'Clear' : 'Select all'}
            </TextButton>
            {chosen.length > 0 && (
              <Button size="sm" className="font-display" disabled={!!progressText} onClick={approveChosen}>
                <Check aria-hidden="true" />
                {progressText ?? `Approve ${chosen.length}`}
              </Button>
            )}
          </div>
        )}
      </div>

      {all.length === 0 && <PhoneEmpty icon={Check} tone="done" title="All checked" text={`Nothing else from ${name} waits for you.`}><Button variant="outline" size="sm" className="mt-3" onClick={onLeave}>Back to the queue</Button></PhoneEmpty>}

      {isPhone ? (
        <div className="flex flex-col gap-4 pt-4">
          {columns.map(({ title, work }) => <PhoneListSection key={title} title={title} count={work.length} line={lateText(work, now)}>{rowsOf(work)}</PhoneListSection>)}
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {columns.map(({ title, work }) => (
            <section key={title} aria-label={title} className="flex min-w-0 flex-col gap-3">
              <h3 className="flex items-baseline gap-1.5 px-1 t-meta font-display font-semibold text-text-secondary">
                {title} <span className="font-medium tabular-nums">{work.length} {lateText(work, now)}</span>
              </h3>
              {rowsOf(work)}
            </section>
          ))}
        </div>
      )}

      {isPhone && all.length > 1 && (
        <BottomAction><Button size="lg" className="w-full font-display" disabled={!!progressText} onClick={() => onApproveAll(all)}>{progressText ?? `Approve all ${all.length}`}</Button></BottomAction>
      )}
    </>
  );
};
