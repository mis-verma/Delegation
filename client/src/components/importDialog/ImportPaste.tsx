import { cn } from '@/lib/utils';
import { Button } from '../button';

interface ImportPasteProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  status: string;
  canRead: boolean;
  reading: boolean;
  onRead: () => void;
}

/** "Or paste from Excel / Sheets", under the upload box. */
export const ImportPaste = ({ id, label, placeholder, value, onChange, status, canRead, reading, onRead }: ImportPasteProps) => (
  <>
    <div className="flex items-center gap-2 t-meta text-text-muted" aria-hidden>
      <span className="h-px flex-1 bg-border" />
      or paste from Excel / Sheets
      <span className="h-px flex-1 bg-border" />
    </div>
    <div className="flex flex-col gap-2">
      <textarea
        data-writing-help="off"
        id={id}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={value ? 5 : 2}
        spellCheck={false}
        placeholder={placeholder}
        className="field-box resize-y font-mono placeholder:font-sans"
      />
      <div className={cn('flex items-center justify-between gap-2', !value && 'hidden')}>
        <p className="t-meta text-text-muted" aria-live="polite">{status}</p>
        <Button size="sm" onClick={onRead} disabled={!canRead} isLoading={reading} className="shrink-0">
          Read rows
        </Button>
      </div>
    </div>
  </>
);
