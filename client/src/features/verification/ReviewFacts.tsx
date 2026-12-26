import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Collapse } from '../../components';
import { complianceToneClass } from '../checklist/checklistDisplay';
import { marksText, totalPoints } from '../checklist/pointsScore';
import { ComplianceMeter } from './ComplianceMeter';
import { PersonContext } from './PersonContext';
import type { ChecklistInstanceItem } from '../../api/checklistInstances';
import type { ChecklistRisk } from './verificationModel';

interface FactProps {
  label: string;
  value: string;
  tone: string;
  /** Goes to the first question behind the number, when there is one. */
  onClick?: () => void;
}

const FACT = 'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-2 text-center';

const Fact = ({ label, value, tone, onClick }: FactProps) => {
  const body = (
    <>
      <span className={cn('t-section font-display font-bold leading-none tabular-nums', tone)}>{value}</span>
      <span className="t-meta font-medium text-text-muted">{label}</span>
    </>
  );
  return onClick
    ? <button type="button" onClick={onClick} title="Go to the first one" className={cn(FACT, 'cursor-pointer outline-none transition-colors duration-150 ease-out hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40')}>{body}</button>
    : <span className={FACT}>{body}</span>;
};

interface ReviewFactsProps {
  id: string;
  risk: ChecklistRisk;
  items: ChecklistInstanceItem[];
  /** An audit shows the marks it scored before the percentage. */
  audit: boolean;
  onUnanswered?: () => void;
  onWrong?: () => void;
  onNoPhoto?: () => void;
}

/** The run in three numbers. The answer breakdown and the person's last 30 days load only when opened. */
export const ReviewFacts = ({ id, risk, items, audit, onUnanswered, onWrong, onNoPhoto }: ReviewFactsProps) => {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const marks = useMemo(() => (audit ? totalPoints(items) : null), [audit, items]);
  const { completion, compliance, photosNeeded, photosHave, photosTaken } = risk;
  const toggle = () => { setOpened(true); setOpen((v) => !v); };
  return (
    // Stays in view while the questions scroll. Opened up it is too tall for a phone, so then it scrolls away.
    <div className={cn('-mb-2 bg-surface pt-4 pb-2', !open && 'sticky top-0 z-10')}>
    <section aria-label="Run summary" className="rounded-xl border border-border/60">
      <div className="flex items-stretch divide-x divide-border/50">
        <Fact label={audit ? 'Completion' : 'Filled'} value={`${Math.round(completion)}%`} tone={completion < 100 ? 'text-danger' : 'text-text'} onClick={onUnanswered} />
        {marks && marks.max > 0 && <Fact label="Marks" value={`${marksText(marks.earned)}/${marksText(marks.max)}`} tone="text-text" onClick={onWrong} />}
        <Fact label={audit ? 'Compliance' : 'Right'} value={compliance === null ? '–' : `${audit ? compliance : Math.round(compliance)}%`} tone={compliance === null ? 'text-text-muted' : complianceToneClass(compliance)} onClick={onWrong} />
        <Fact label="Photos" value={photosNeeded > 0 ? `${photosHave}/${photosNeeded}` : photosTaken > 0 ? `${photosTaken}` : '–'} tone={photosNeeded > photosHave ? 'text-danger' : photosNeeded + photosTaken === 0 ? 'text-text-muted' : 'text-text'} onClick={onNoPhoto} />
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={id}
          aria-label="More about this run"
          title="More about this run"
          className="flex w-11 shrink-0 cursor-pointer items-center justify-center rounded-r-xl text-text-muted outline-none transition-colors duration-150 ease-out hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40"
        >
          <ChevronDown size={16} aria-hidden className={cn('transition-transform duration-150 ease-out motion-reduce:transition-none', open && 'rotate-180')} />
        </button>
      </div>
      <Collapse id={id} open={open}>
        {opened && (
          <div className="flex flex-col gap-3 border-t border-border/50 p-3">
            <ComplianceMeter risk={risk} />
            <PersonContext items={items} />
          </div>
        )}
      </Collapse>
    </section>
    </div>
  );
};
