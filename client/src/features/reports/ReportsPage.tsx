import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Check, ClipboardList, FileCheck2, FileDown, Grid3x3, ListChecks, Ticket, Timer, Trophy, type LucideIcon } from 'lucide-react';
import { PageHeader } from '../../components';
import { cn } from '@/lib/utils';
import { useAuth } from '../../context/AuthContext';
import { ReportExportPanel } from './ReportExportPanel';
import { ReportBadge } from './submissions/ReportBadge';
import type { ReportModule } from '../../api/reports';

interface ModuleDef {
  key: ReportModule;
  label: string;
  icon: LucideIcon;
  tile: string;
  description: string;
  covers: string;
}

const MODULES: ModuleDef[] = [
  {
    key: 'tickets',
    label: 'Tickets',
    icon: Ticket,
    tile: 'from-success to-success-strong',
    description: 'Download tickets by department: a summary, a week or month breakdown, and every ticket in the period.',
    covers: 'By department, TAT',
  },
  {
    key: 'tasks',
    label: 'Delegations',
    icon: ClipboardList,
    tile: 'from-coral-500 to-coral-600',
    description: 'Download delegations by department: a summary, a week or month breakdown, and every delegation in the period.',
    covers: 'By department, assignee',
  },
  {
    key: 'checklists',
    label: 'Checklists',
    icon: ListChecks,
    tile: 'from-primary-500 to-primary-700',
    description: 'Every recurring checklist instance generated in the selected period, with completion progress per instance.',
    covers: 'Runs and completion',
  },
];

interface ViewDef {
  to: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  tags: string[];
  coordinatorsOnly?: boolean;
}

const VIEWS: ViewDef[] = [
  { to: '/admin/reports/checklists', label: 'Checklist submissions', hint: 'Every run with its score and review, each with a printable report', icon: FileCheck2, tags: ['PDF', 'Excel'], coordinatorsOnly: true },
  { to: '/tickets/turnaround', label: 'Turnaround breaches', hint: 'Head time and person time per person and department', icon: Timer, tags: ['Excel'] },
  { to: '/admin/scores', label: 'Scores tables', hint: 'Department, store and people rankings', icon: Trophy, tags: ['Excel'] },
  { to: '/team/fill/checklists', label: 'Checklist fill', hint: 'Mon to Sun fill matrix for every checklist', icon: Grid3x3, tags: ['Excel'] },
];

const SECTION_TITLE = 't-card font-display font-bold uppercase tracking-wide text-text-secondary';

export const ReportsPage = () => {
  const [activeModule, setActiveModule] = useState<ReportModule>('tickets');
  const active = MODULES.find((m) => m.key === activeModule)!;
  const { user } = useAuth();
  const isCoordinator = user?.role === 'ADMIN' || user?.role === 'PC';
  const views = VIEWS.filter((v) => !v.coordinatorsOnly || isCoordinator);

  return (
    <div className="flex w-full max-w-5xl flex-col gap-5 pt-2.5">
      <PageHeader icon={FileDown} title="Reports" subtitle="Open a live report, or download a file for any period." />

      <section aria-labelledby="reports-open" className="flex flex-col gap-2.5">
        <h2 id="reports-open" className={SECTION_TITLE}>Open a report</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {views.map(({ to, label, hint, icon: Icon, tags }) => (
            <Link
              key={to}
              viewTransition
              to={to}
              className="group flex min-h-14 items-center gap-3 rounded-xl border border-border/60 bg-surface px-3 py-2.5 outline-none transition-[border-color,transform] duration-150 ease-out hover:border-primary-400/60 focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985]"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-500/10 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300" aria-hidden="true">
                <Icon className="size-4.5" strokeWidth={2.25} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="t-card font-display font-bold text-text">{label}</span>
                  {tags.map((tag) => <ReportBadge key={tag} tone="plain" label={tag} className="h-5 px-1.5" />)}
                </span>
                <span className="t-meta text-text-muted max-sm:hidden">{hint}</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-text-light transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary-600" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="reports-download" className="flex flex-col gap-2.5">
        <h2 id="reports-download" className={SECTION_TITLE}>Download a file</h2>
        <div role="radiogroup" aria-label="What to export" className="grid grid-cols-3 gap-2">
          {MODULES.map(({ key, label, icon: Icon, tile, covers }) => {
            const selected = key === activeModule;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setActiveModule(key)}
                className={cn(
                  'relative flex min-h-14 cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center outline-none transition-[border-color,background-color,transform] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985] sm:flex-row sm:gap-3 sm:text-left',
                  selected ? 'border-primary-500/60 bg-primary-500/8 dark:bg-primary-500/12' : 'border-border/60 bg-surface hover:border-border-hover',
                )}
              >
                <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg bg-linear-to-br text-white', tile)} aria-hidden="true">
                  <Icon className="size-4.5" strokeWidth={2.25} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="t-card font-display font-bold text-text">{label}</span>
                  <span className="t-meta text-text-muted max-sm:hidden">{covers}</span>
                </span>
                {selected && (
                  <span className="absolute top-1.5 right-1.5 flex size-4.5 items-center justify-center rounded-full bg-primary-600 text-white sm:static sm:size-5" aria-hidden="true">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <ReportExportPanel reportModule={active.key} description={active.description} />
      </section>
    </div>
  );
};
