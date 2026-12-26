import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Collapse } from '../collapse';
import { ImportCard } from './ImportCard';
import { ImportDropzone } from './ImportDropzone';
import { SheetColumns, type SheetColumn } from './SheetColumns';

interface ImportUploadProps {
  onFile: (file: File) => void;
  reading: boolean;
  accept?: readonly string[];
  limit?: string;
  columns: readonly SheetColumn[];
  /** Template and sample downloads, beside the guide title. */
  actions: ReactNode;
  note?: ReactNode;
  /** More about what the sheet can hold, under its columns. */
  guide?: ReactNode;
  /** Another way to add rows, such as pasting them. */
  children?: ReactNode;
}

/** First step of an import: add the rows, with what the sheet needs underneath. */
export const ImportUpload = ({ onFile, reading, accept, limit, columns, actions, note, guide, children }: ImportUploadProps) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const required = columns.filter((c) => c.required).map((c) => c.name);
  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <ImportCard id={`${id}-rows`} title="Add your rows">
        <ImportDropzone onFile={onFile} reading={reading} accept={accept} limit={limit} />
        {children}
      </ImportCard>
      <ImportCard id={`${id}-guide`} title="What goes in the sheet" actions={actions}>
        <div className="flex flex-col">
          {required.length > 0 && <p className="text-sm text-text-secondary">Must have <span className="font-semibold text-text">{required.join(', ')}</span>.</p>}
          {note && <p className="t-meta text-text-muted">{note}</p>}
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls={`${id}-all`}
            className="flex min-h-9 cursor-pointer items-center gap-1.5 self-start rounded-lg text-sm font-display font-semibold text-primary-700 outline-none transition-colors duration-150 hover:text-primary-800 focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:min-h-11 dark:text-primary-300"
          >
            {open ? 'Hide' : `See all ${columns.length} columns${guide ? ' and answer types' : ''}`}
            <ChevronDown className={cn('size-4 shrink-0 transition-transform duration-200 ease-out', open && 'rotate-180')} aria-hidden />
          </button>
          <Collapse id={`${id}-all`} open={open}>
            <div className="flex flex-col gap-3 pt-1">
              <SheetColumns columns={columns} />
              {guide}
            </div>
          </Collapse>
        </div>
      </ImportCard>
    </div>
  );
};
