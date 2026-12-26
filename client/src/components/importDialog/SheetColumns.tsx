import { cn } from '@/lib/utils';

export interface SheetColumn {
  /** Exactly the header the server reads. */
  name: string;
  required: boolean;
  help: string;
}

export const SHEET_ENTRY_CLASS = 'flex min-w-0 flex-col gap-0.5 border-b border-border/60 py-2';
export const SHEET_LIST_CLASS = 'grid gap-x-6';
export const SHEET_HINT_CLASS = 't-meta text-text-secondary';
export const SHEET_SUBHEAD_CLASS = 't-meta font-display font-semibold text-text-secondary';

/** Each column with what goes in it. Red * marks a required column. */
export const SheetColumns = ({ columns }: { columns: readonly SheetColumn[] }) => (
  <div className="flex flex-col gap-1.5">
    <h4 className={SHEET_SUBHEAD_CLASS}>
      Columns <span className="font-normal text-text-muted">· <span className="text-warning">*</span> required</span>
    </h4>
    <dl className={cn(SHEET_LIST_CLASS, 'sm:grid-cols-2')}>
      {columns.map((c) => (
        <div key={c.name} className={SHEET_ENTRY_CLASS}>
          <dt className="t-meta font-display font-bold text-text">
            {c.name}
            {c.required && <span className="text-warning" aria-label="required">*</span>}
          </dt>
          <dd className={SHEET_HINT_CLASS}>{c.help}</dd>
        </div>
      ))}
    </dl>
  </div>
);
