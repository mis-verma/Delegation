import { useMemo, useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { Button, InlineError } from '../../../../components';
import { ImportPaste, ImportUpload, type SheetColumn } from '../../../../components/importDialog';
import { notifyError } from '../../../../lib/queryHelpers';
import { pastedRowsToCsv } from './pastedTable';
import { STEP_SCROLL } from './sheetSteps';

const ACCEPTED = ['.csv', '.xlsx', '.xls', '.pdf'];

interface ImportUploadStepProps {
  pasteId: string;
  columns: readonly SheetColumn[];
  /** What else the sheet can hold, under its columns. */
  guide?: ReactNode;
  onFile: (file: File) => void;
  downloadTemplate: () => Promise<unknown>;
  reading: boolean;
  error: string | null;
}

const pasteStatus = (rows: number | undefined) =>
  rows === undefined ? 'Needs a header row and at least 1 row' : `${rows} ${rows === 1 ? 'row' : 'rows'} found`;

/** First step of both sheet imports: drop or choose a file, or paste the rows, with what the sheet needs underneath. */
export const ImportUploadStep = ({ pasteId, columns, guide, onFile, downloadTemplate, reading, error }: ImportUploadStepProps) => {
  const [pasted, setPasted] = useState('');
  const [downloading, setDownloading] = useState(false);
  const table = useMemo(() => (pasted.trim() ? pastedRowsToCsv(pasted) : null), [pasted]);

  const readPasted = () => table && onFile(new File([table.csv], 'pasted-rows.csv', { type: 'text/csv' }));
  const getTemplate = async () => {
    setDownloading(true);
    try {
      await downloadTemplate();
    } catch (err) {
      notifyError(err, "Couldn't download the template. Try again.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className={STEP_SCROLL}>
      <div className="flex flex-col gap-3">
        {error && <InlineError message={error} />}
        <ImportUpload
          onFile={onFile}
          reading={reading}
          accept={ACCEPTED}
          columns={columns}
          guide={guide}
          actions={(
            <Button variant="outline" size="sm" onClick={() => void getTemplate()} isLoading={downloading} className="pointer-coarse:h-11">
              <Download size={16} aria-hidden="true" />
              Download template
            </Button>
          )}
        >
          <ImportPaste
            id={pasteId}
            label="Paste rows from Excel or Google Sheets, with the header row"
            placeholder="Copy the rows with the header row, and paste them here."
            value={pasted}
            onChange={setPasted}
            status={pasteStatus(table?.dataRows)}
            canRead={!!table}
            reading={reading}
            onRead={readPasted}
          />
        </ImportUpload>
      </div>
    </div>
  );
};
