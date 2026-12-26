import { memo, useState } from 'react';
import { useNavigate } from 'react-router';
import { ExternalLink } from 'lucide-react';
import { Button, Modal } from '../../components';
import { useAuth } from '../../context/AuthContext';
import { DecidedFooter } from './DecidedFooter';
import { ReadOnlyReview } from './ReviewPane';
import { sentLine } from './sentLine';
import type { ChecklistRow } from './verificationModel';

interface ResponseSheetProps {
  row: ChecklistRow | null;
  onClose: () => void;
}

/** A decided response over the list, laid out like the review. It keeps the last one on screen while it slides away. */
export const ResponseSheet = memo(function ResponseSheet({ row, onClose }: ResponseSheetProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [shown, setShown] = useState(row);
  if (row && row !== shown) setShown(row);
  const run = row ?? shown;
  const managesRuns = user?.role === 'ADMIN' || user?.role === 'PC';
  return (
    <Modal
      open={!!row}
      onClose={onClose}
      title={run?.instance.title ?? 'Response'}
      description={run ? sentLine(run) : undefined}
      size="2xl"
      bodyClassName="pt-0"
      contentClassName="max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:rounded-none"
      footer={run ? (
        <DecidedFooter instance={run.instance} onReopened={onClose}>
          {managesRuns && (
            <Button size="sm" variant="outline" className="pointer-coarse:h-11" onClick={() => void navigate(`/checklists/${run.id}`, { viewTransition: true })}>
              <ExternalLink size={16} aria-hidden />
              Open page
            </Button>
          )}
        </DecidedFooter>
      ) : undefined}
    >
      {run && <ReadOnlyReview key={run.id} row={run} />}
    </Modal>
  );
});
