import { useState } from 'react';
import { toast } from 'sonner';
import { FileSpreadsheet, LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SHEET_FILES, fileLabels, isAcceptedFile } from './importFile';

interface ImportDropzoneProps {
  onFile: (file: File) => void;
  reading: boolean;
  accept?: readonly string[];
  /** Short limit after the file types, such as "up to 500 rows". */
  limit?: string;
}

/** The one upload box every import uses: drop a file, or tap to choose it. */
export const ImportDropzone = ({ onFile, reading, accept = SHEET_FILES, limit }: ImportDropzoneProps) => {
  const [dragOver, setDragOver] = useState(false);
  const labels = fileLabels(accept);

  const takeFile = (file: File | undefined) => {
    if (!file) return;
    if (!isAcceptedFile(file.name, accept)) {
      toast.error(`Use a ${labels.join(' or ')} file.`);
      return;
    }
    onFile(file);
  };

  return (
    <label
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); takeFile(e.dataTransfer.files?.[0]); }}
      aria-busy={reading}
      className={cn(
        'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-5 text-center transition-[color,background-color,border-color,scale] duration-200 ease-out active:scale-[0.99] sm:py-7',
        'has-[:focus-visible]:border-primary-500 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-500/30',
        dragOver ? 'scale-[1.01] border-primary-500 bg-primary-500/8' : 'border-border pointer-fine:hover:border-primary-400 pointer-fine:hover:bg-surface-hover active:bg-surface-hover',
        reading && 'pointer-events-none border-primary-500 bg-primary-500/5',
      )}
    >
      <input
        type="file"
        accept={accept.join(',')}
        className="sr-only"
        onChange={(e) => { takeFile(e.target.files?.[0]); e.target.value = ''; }}
      />
      <span className="flex size-12 items-center justify-center rounded-full bg-success-strong text-white" aria-hidden="true">
        {reading ? <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" /> : <FileSpreadsheet className="size-5" />}
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="t-card font-display font-semibold text-text" aria-live="polite">
          {reading ? 'Reading your file…' : (
            <>
              {/* A finger cannot drop a file, so touch screens just offer to choose one. */}
              <span className="pointer-coarse:hidden">Drop a file or <span className="text-primary-700 dark:text-primary-300">browse</span></span>
              <span className="hidden pointer-coarse:inline">Choose a <span className="text-primary-700 dark:text-primary-300">file</span></span>
            </>
          )}
        </span>
        <span className="t-meta text-text-muted">{[...labels, limit].filter(Boolean).join(' · ')}</span>
      </span>
    </label>
  );
};
