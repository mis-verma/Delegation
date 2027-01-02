import { Fragment } from 'react';
import { cn } from '@/lib/utils';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { ImportCards, type ImportRowsProps } from './ImportCards';
import { ImportCheck } from './ImportCheck';
import { CARD_CLASS } from '@/components/card';

const HEAD_CELL = 'sticky top-0 z-20 bg-primary-800 px-2 py-2.5 text-left t-meta font-semibold whitespace-nowrap text-white first:pl-3 last:pr-3';
const CELL = 'min-w-0 px-2 py-2 align-top t-meta text-text-secondary last:pr-3';

/** Rows that can be corrected before importing: a table on wide screens, cards below `lg`. */
export const ImportTable = <T,>(props: ImportRowsProps<T>) => {
  const isWide = useMediaQuery('(min-width: 1024px)');
  if (!isWide) return <ImportCards {...props} />;

  const { label, columns, rows, rowKey, rowName, isPicked, canPick = () => true, onPick, details } = props;
  return (
    <div className={cn(CARD_CLASS, 'relative max-h-[min(56svh,44rem)] overflow-auto overscroll-x-contain')}>
      <table className="w-full border-separate border-spacing-0">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            <th scope="col" className={cn(HEAD_CELL, 'left-0 z-30 w-11')}><span className="sr-only">Add</span></th>
            {columns.map((c) => <th key={c.key} scope="col" className={HEAD_CELL}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const picked = isPicked(row);
            const extra = details?.(row);
            return (
              <Fragment key={rowKey(row)}>
                <tr className={cn('[&>td]:border-t [&>td]:border-border/50 [&>td]:transition-opacity [&>td]:duration-200', !picked && '[&>td:not(:first-child)]:opacity-50')}>
                  <td className="sticky left-0 z-10 bg-surface py-2 pl-3 align-top">
                    <label className="flex h-10 w-fit cursor-pointer items-center pointer-coarse:h-11 has-disabled:cursor-not-allowed">
                      <ImportCheck checked={picked} disabled={!canPick(row)} onChange={(next) => onPick(row, next)} label={`Add ${rowName(row)}`} />
                    </label>
                  </td>
                  {columns.map((c) => (
                    <td key={c.key} className={cn(CELL, c.className)}>
                      <div className="flex min-w-0 flex-col gap-1">{c.render(row)}</div>
                    </td>
                  ))}
                </tr>
                {extra && (
                  <tr>
                    <td />
                    <td colSpan={columns.length} className="px-2 pb-3">{extra}</td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
