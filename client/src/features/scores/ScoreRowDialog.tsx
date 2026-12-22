import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { Button } from '../../components';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../components/ui/dialog';
import type { ExplorerRow, ExplorerView } from '../../api/scores';
import { MODULE_LABEL, SCORE_LABEL, type ScoreModule } from '../../lib/scoreLabels';
import type { DrillSubject } from '../dashboard/scoreDrill';
import { HowCalculated } from './HowCalculated';
import { ModuleBlock } from './ModuleBlock';
import { DRILL_LINK_CLASS } from './controlStyles';
import { CountsLine, ScorePct } from './ScorePct';
import { DepartmentLine } from './scoreTableParts';
import { drillTargets, isForeignDepartment, itemLinksFor, type DrillLink, type ItemLinkWindow, type ScoreScope } from './scoresDisplay';

const KIND_WORD: Record<ExplorerRow['kind'], string> = {
  department: 'Department', store: 'Store', person: 'Person', checklist: 'Checklist', module: 'Module', total: 'Total', unassigned: 'Unassigned work',
};

interface ScoreRowDialogProps {
  row: ExplorerRow | null;
  modules: readonly ScoreModule[];
  windowLabel: string;
  window: ItemLinkWindow;
  orgWide: boolean;
  parentSubject: DrillSubject;
  scope?: ScoreScope;
  onClose: () => void;
  onDrill: (row: ExplorerRow, view: ExplorerView) => void;
}

const listWords = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

const subjectOf = (row: ExplorerRow, parentSubject: DrillSubject): DrillSubject =>
  row.kind === 'department' || row.kind === 'store' || row.kind === 'person' ? { kind: row.kind, id: row.id } : parentSubject;

export const ScoreRowDialog = ({ row, modules, windowLabel, window, orgWide, parentSubject, scope, onClose, onDrill }: ScoreRowDialogProps) => {
  const foreign = !!row && isForeignDepartment(row, scope);
  const scored = row ? modules.filter((m) => row[m].due > 0) : [];
  const idle = row ? modules.filter((m) => row[m].due === 0) : [];
  // With one module scored, its score is the overall score, so the header figure is enough.
  const showModuleScore = scored.length > 1;
  return (
  <Dialog open={!!row} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="gap-4 p-5 sm:max-w-lg sm:p-6">
      {row && (
        <>
          <div className="flex items-start justify-between gap-3 pr-10">
            <div className="flex min-w-0 flex-col gap-0.5">
              <DialogTitle className="t-section font-display font-bold text-text">{row.name}</DialogTitle>
              {row.kind === 'person' && <DepartmentLine name={row.departmentName} />}
              <DialogDescription className="t-meta text-text-muted">
                {[KIND_WORD[row.kind], row.left ? 'Has left' : row.inactive ? 'Switched off' : null, windowLabel].filter(Boolean).join(' · ')}
              </DialogDescription>
            </div>
            {row.totalDue > 0 && (
              <div className="flex shrink-0 flex-col items-end">
                <span className="t-stat font-display"><ScorePct value={row.overall} strong /></span>
                <span className="flex items-center gap-0.5 t-meta text-text-muted">{SCORE_LABEL.overall}<HowCalculated figure="overall" /></span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3">
            {scored.map((m) => {
              const b = row[m];
              const links: DrillLink[] = !foreign && b.due > 0 && row.kind !== 'unassigned' && row.kind !== 'total' ? itemLinksFor(orgWide, subjectOf(row, parentSubject), window, row, m) : [];
              return (
                <ModuleBlock
                  key={m}
                  module={m}
                  block={b}
                  headerRight={showModuleScore && <span className="flex items-center gap-1.5 t-meta text-text-muted">{SCORE_LABEL.overall} <ScorePct value={b.score} strong /></span>}
                  counts={<CountsLine due={b.due} done={b.done} late={b.late} notDone={b.notDone} open={b.open} />}
                  footer={links.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {links.map((l) => (
                        <Link key={l.label} viewTransition to={l.href} className={DRILL_LINK_CLASS}>
                          {l.label} <ChevronRight className="size-4" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  )}
                />
              );
            })}
            {idle.length > 0 && (
              <p className="rounded-xl bg-surface-hover/60 px-3 py-2.5 t-meta text-text-muted">
                Nothing due for {listWords(idle.map((m) => MODULE_LABEL[m]))} in this period.
              </p>
            )}
          </div>

          {row.kind === 'checklist' && orgWide && (
            <Link viewTransition to={`/admin/scheduled-checklists/${row.id}`} className={DRILL_LINK_CLASS}>
              Open this checklist <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          )}

          {foreign && <p className="t-meta text-text-muted">This is another department. You see its scores to compare. Its people and checklists open for its own head.</p>}

          {!foreign && drillTargets(row).length > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row">
              {drillTargets(row).map((t, i) => (
                <Button key={t.view} type="button" variant={i === 0 ? 'primary' : 'outline'} className="pointer-coarse:min-h-11 sm:flex-1" onClick={() => onDrill(row, t.view)}>
                  {t.label}
                </Button>
              ))}
            </div>
          )}
        </>
      )}
    </DialogContent>
  </Dialog>
  );
};
