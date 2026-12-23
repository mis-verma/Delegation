import { useId, type ReactNode } from 'react';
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
  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <ImportCard id={`${id}-rows`} title="Add your rows">
        <ImportDropzone onFile={onFile} reading={reading} accept={accept} limit={limit} />
        {children}
      </ImportCard>
      <ImportCard id={`${id}-guide`} title="What goes in the sheet" actions={actions}>
        <SheetColumns columns={columns} />
        {guide}
        {note && <p className="t-meta text-text-muted">{note}</p>}
      </ImportCard>
    </div>
  );
};
