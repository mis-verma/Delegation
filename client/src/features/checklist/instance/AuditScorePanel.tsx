import { memo, useMemo, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { PANEL_CLASS } from '../../../components';
import { RadialGauge } from '../../../components/radialGauge/RadialGauge';
import { useAssignableUsersQuery } from '../hook';
import { floorPoints, marksText, totalPoints, type PointScorable, type PointsTally, type SectionTally } from '../pointsScore';
import { complianceToneClass } from '../checklistDisplay';
import { STICKY_HEAD } from './focusRow';

type Items = readonly PointScorable[];

const isAnswered = (section: SectionTally) => section.answered === section.scored;

const useNameById = () => {
  const { data: people } = useAssignableUsersQuery();
  return useMemo(
    () => new Map(people?.map((p) => [p.id, [p.firstName, p.lastName].filter(Boolean).join(' ')])),
    [people],
  );
};

/** "2/3 answered, Asha Sharma": how far a section is, and who it belongs to. */
const sectionNote = (section: SectionTally, nameById: ReadonlyMap<string, string>) =>
  [section.scored > 0 && `${section.answered}/${section.scored} answered`, section.sectionOwnerId && nameById.get(section.sectionOwnerId)].filter(Boolean).join(', ');

const Stat = ({ label, value, of }: { label: string; value: ReactNode; of: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-1.5">
    <dt className="t-meta font-medium text-text-muted">{label}</dt>
    <dd className="t-stat font-display font-bold leading-none tabular-nums text-text">
      {value}
      <span className="t-card font-semibold text-text-muted"> / {of}</span>
    </dd>
  </div>
);

interface AuditScorePanelProps {
  items: Items;
  done: number;
  total: number;
}

/** An audit's scorecard: compliance as a ring, the marks behind it, and how much is answered. The ring takes its colour once every question is. */
export const AuditScorePanel = memo(function AuditScorePanel({ items, done, total: questions }: AuditScorePanelProps) {
  const total = useMemo(() => totalPoints(items), [items]);
  const pct = total.pct ?? 0;
  const tone = done >= questions ? complianceToneClass(pct) : 'text-primary-600 dark:text-primary-300';
  return (
    <section aria-label="Audit score" {...STICKY_HEAD} className={cn(PANEL_CLASS, 'sticky top-0 z-20 flex items-center gap-4 px-3.5 py-2.5 sm:gap-6 sm:px-4')}>
      {total.pct !== null && (
        <RadialGauge percent={pct} size={64} variant="circle" gradientFrom="currentColor" gradientTo="currentColor" ariaLabel={`Audit compliance ${pct}%`} className={tone}>
          <span className="t-card font-display font-bold tabular-nums">{pct}%</span>
        </RadialGauge>
      )}
      <dl className="grid flex-1 grid-cols-2 gap-3">
        {total.pct !== null && <Stat label="Audit score" value={marksText(total.earned)} of={marksText(total.max)} />}
        <Stat label="Answered" value={done} of={questions} />
      </dl>
    </section>
  );
});

/** Coloured once everything in it is answered, like the total. */
const Figure = ({ tally, complete, strong = false }: { tally: PointsTally; complete: boolean; strong?: boolean }) => (
  <span className="flex shrink-0 items-baseline gap-2 font-display tabular-nums">
    <span className="t-meta text-text-muted">{marksText(tally.earned)}/{marksText(tally.max)}</span>
    {tally.pct !== null && <span className={cn('min-w-10 text-right font-bold', strong ? 't-card' : 't-meta', complete ? complianceToneClass(tally.pct) : 'text-text-secondary')}>{tally.pct}%</span>}
  </span>
);

/** Heads a section while an audit is filled: its name, how much is answered, and what it scored so far. */
export const AuditSectionHeading = ({ section }: { section: SectionTally }) => {
  const nameById = useNameById();
  return (
    <div className="col-span-full flex items-baseline justify-between gap-3 px-1 pt-1">
      <h2 className="min-w-0 t-card font-display font-bold text-text break-words">
        {[section.floor, section.section].filter(Boolean).join(' · ')}
        <span className="t-meta font-medium text-text-muted"> {sectionNote(section, nameById)}</span>
      </h2>
      {section.scored > 0 && <Figure tally={section} complete={isAnswered(section)} />}
    </div>
  );
};

/** The score of each floor and section. Nothing for an audit without sections, or with one question in each, where the questions already say it. */
export const AuditSections = memo(function AuditSections({ items }: { items: Items }) {
  const floors = useMemo(() => floorPoints(items), [items]);
  const nameById = useNameById();
  const sections = floors.flatMap((f) => f.sections);
  if (!sections.some((s) => s.floor || s.section) || sections.every((s) => s.scored === 1)) return null;

  return (
    <ul aria-label="Score by section" className="flex flex-col divide-y divide-border/50 rounded-xl border border-border/60 px-3">
      {floors.map((floor) => (
        <li key={floor.floor ?? ''} className="flex flex-col py-1.5">
          {floor.floor && (
            <div className="flex min-h-8 items-center justify-between gap-3">
              <span className="min-w-0 truncate t-card font-display font-bold text-text">{floor.floor}</span>
              <Figure tally={floor} complete={floor.sections.every(isAnswered)} strong />
            </div>
          )}
          <ul className="flex flex-col">
            {floor.sections.map((section) => (
              <li key={section.key} className="flex min-h-8 items-center justify-between gap-3">
                <span className="min-w-0 truncate t-meta text-text-secondary">
                  <span className="font-semibold">{section.section ?? 'No section'}</span>
                  <span className="text-text-muted"> {sectionNote(section, nameById)}</span>
                </span>
                <Figure tally={section} complete={isAnswered(section)} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
});
