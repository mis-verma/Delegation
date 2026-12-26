import { memo, useMemo, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useAssignableUsersQuery } from '../hook';
import { floorPoints, marksText, totalPoints, type PointScorable, type PointsTally, type SectionTally } from '../pointsScore';
import { complianceToneClass } from '../checklistDisplay';

type Items = readonly PointScorable[];

const isAnswered = (section: SectionTally) => section.answered === section.scored;

const Tile = ({ label, tone = 'text-text', children }: { label: string; tone?: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-border/60 px-3 py-2.5">
    <dt className="t-meta font-medium text-text-muted">{label}</dt>
    <dd className={cn('t-stat font-display font-bold leading-none tabular-nums', tone)}>{children}</dd>
  </div>
);

interface AuditScorePanelProps {
  items: Items;
  /** Every question is answered, so the score is final and takes its colour. */
  complete: boolean;
}

/** What an audit scored: marks earned of the marks on offer, then the same as a percentage. */
export const AuditScorePanel = memo(function AuditScorePanel({ items, complete }: AuditScorePanelProps) {
  const total = useMemo(() => totalPoints(items), [items]);
  if (total.pct === null) return null;
  const tone = complete ? complianceToneClass(total.pct) : undefined;
  return (
    <section aria-label="Audit score" className="flex flex-col gap-2">
      <dl className="grid grid-cols-2 gap-2">
        <Tile label="Audit score">
          {marksText(total.earned)}
          <span className="t-card font-semibold text-text-muted"> / {marksText(total.max)}</span>
        </Tile>
        <Tile label="Audit compliance" tone={tone}>{total.pct}%</Tile>
      </dl>
      <AuditSections items={items} />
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

/** The score of each floor and section. Nothing for an audit without sections. */
export const AuditSections = memo(function AuditSections({ items }: { items: Items }) {
  const floors = useMemo(() => floorPoints(items), [items]);
  const { data: people } = useAssignableUsersQuery();
  const nameById = useMemo(
    () => new Map(people?.map((p) => [p.id, [p.firstName, p.lastName].filter(Boolean).join(' ')])),
    [people],
  );
  if (!floors.some((f) => f.floor || f.sections.some((s) => s.section))) return null;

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
                  <span className="text-text-muted">
                    {' '}{section.answered}/{section.scored} answered
                    {section.sectionOwnerId && nameById.has(section.sectionOwnerId) && `, ${nameById.get(section.sectionOwnerId)}`}
                  </span>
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
