import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { Button } from '../../../components';
import { ChecklistReportDialog } from './ChecklistReportDialog';

export const ChecklistReportButton = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="lg" className="h-11 shrink-0 rounded-xl px-4 text-sm max-sm:w-11 max-sm:px-0" onClick={() => setOpen(true)} title="Download report">
        <FileDown size={16} aria-hidden />
        <span className="max-sm:sr-only">Download report</span>
      </Button>
      {open && <ChecklistReportDialog onClose={() => setOpen(false)} />}
    </>
  );
};
