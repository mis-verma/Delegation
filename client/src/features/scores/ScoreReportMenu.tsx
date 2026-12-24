import { Suspense, lazy, useState, type ComponentProps } from 'react';
import { ExportMenu } from '../../components';
import { useAuth } from '../../context/AuthContext';
import type { EmailReportDialog as EmailReportDialogType } from './EmailReportDialog';
import { canEmailScores, subjectFor, type PageScope } from './scoreEmail';
import { scoreReport, type ScoreReport } from './scoreExport';

const EmailReportDialog = lazy(() => import('./EmailReportDialog').then((m) => ({ default: m.EmailReportDialog })));

interface ScoreReportMenuProps extends Pick<ComponentProps<typeof ExportMenu>, 'filename' | 'title' | 'disabled' | 'className' | 'iconOnly' | 'aria-label'> {
  /** What the page shows right now, or undefined while it has nothing to report. */
  getReport: () => ScoreReport | undefined | Promise<ScoreReport | undefined>;
  scope: PageScope;
  email: Omit<ComponentProps<typeof EmailReportDialogType>, 'initial' | 'onClose'>;
}

/** Export and email for a score page, so every score page hands over the same report. */
export const ScoreReportMenu = ({ getReport, scope, email, ...menu }: ScoreReportMenuProps) => {
  const { user } = useAuth();
  const [emailing, setEmailing] = useState(false);
  const getRows = async () => {
    const report = await getReport();
    return report ? scoreReport(report) : [];
  };
  return (
    <>
      <ExportMenu {...menu} getRows={getRows} onEmail={canEmailScores(user?.role) ? () => setEmailing(true) : undefined} />
      {emailing && (
        <Suspense fallback={null}>
          <EmailReportDialog {...email} initial={subjectFor(scope)} onClose={() => setEmailing(false)} />
        </Suspense>
      )}
    </>
  );
};
