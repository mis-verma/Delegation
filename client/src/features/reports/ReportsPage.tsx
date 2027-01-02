import { Link } from 'react-router';
import { ClipboardList, FileCheck2, FileDown, Grid3x3, ListChecks, Ticket, Timer, Trophy, type LucideIcon } from 'lucide-react';
import { PageHeader, PageTabPanel, PageTabs, type PageTab } from '../../components';
import { cn } from '@/lib/utils';
import { useIsPhone } from '../../lib/useMediaQuery';
import { useAuth } from '../../context/AuthContext';
import { ReportExportPanel } from './ReportExportPanel';
import type { ReportModule } from '../../api/reports';
import { CARD_CLASS } from '@/components/card';
import { useKeptOnBack } from '../../lib/useKeptOnBack';

const MODULES: readonly (PageTab<ReportModule> & { description: string })[] = [
  { value: 'tickets', label: 'Tickets', icon: Ticket, description: 'By department: a summary, a week or month breakdown, and every ticket in the period.' },
  { value: 'tasks', label: 'Delegations', icon: ClipboardList, description: 'By department: a summary, a week or month breakdown, and every delegation in the period.' },
  { value: 'checklists', label: 'Checklists', icon: ListChecks, description: 'Every checklist run in the period, with how much of it was completed.' },
];

interface ViewDef {
  to: string;
  label: string;
  /** What the page is called on a phone. */
  phoneLabel?: string;
  hint: string;
  icon: LucideIcon;
  tile: string;
  coordinatorsOnly?: boolean;
}

const VIEWS: readonly ViewDef[] = [
  { to: '/admin/reports/checklists', label: 'Checklist submissions', hint: 'Every run, by checklist or person', icon: FileCheck2, tile: 'bg-primary-600', coordinatorsOnly: true },
  { to: '/tickets/turnaround', label: 'Turnaround breaches', phoneLabel: 'Ticket speed', hint: 'Late tickets by person and department', icon: Timer, tile: 'bg-danger' },
  { to: '/admin/scores', label: 'Scores tables', hint: 'Department, store and people rankings', icon: Trophy, tile: 'bg-gold-deep' },
  { to: '/team/fill/checklists', label: 'Checklist fill', hint: 'Monday to Sunday, every checklist', icon: Grid3x3, tile: 'bg-success-strong' },
];

export const ReportsPage = () => {
  const isPhone = useIsPhone();
  const [reportModule, setReportModule] = useKeptOnBack<ReportModule>('module', 'tickets');
  const { user } = useAuth();
  const isCoordinator = user?.role === 'ADMIN' || user?.role === 'PC';
  const views = VIEWS.filter((v) => !v.coordinatorsOnly || isCoordinator);

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader icon={FileDown} title="Reports" />

      <nav aria-label="Live reports" className="grid grid-cols-2 gap-2 lg:gap-3 xl:grid-cols-4">
        {views.map(({ to, label, phoneLabel, hint, icon: Icon, tile }) => (
          <Link
            key={to}
            viewTransition
            to={to}
            className={cn(CARD_CLASS, 'flex min-h-14 items-center gap-2 border border-transparent p-2 outline-none transition-[border-color,scale] duration-150 ease-out hover:border-border-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985] sm:gap-3 sm:p-3 lg:rounded-2xl')}
          >
            <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg text-white lg:size-10 lg:rounded-xl', tile)} aria-hidden="true">
              <Icon className="size-4 lg:size-5" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="t-card font-display font-bold leading-tight text-text">{isPhone ? phoneLabel ?? label : label}</span>
              <span className="t-meta text-text-muted max-sm:hidden">{hint}</span>
            </span>
          </Link>
        ))}
      </nav>

      <section aria-labelledby="reports-download" className="flex flex-col gap-3">
        <h2 id="reports-download" className="t-section font-display font-bold text-text">Download a file</h2>
        <PageTabs label="What to download" tabs={MODULES} value={reportModule} onChange={setReportModule}>
          {MODULES.map(({ value, description }) => (
            <PageTabPanel key={value} value={value}>
              <ReportExportPanel reportModule={value} description={description} />
            </PageTabPanel>
          ))}
        </PageTabs>
      </section>
    </div>
  );
};
