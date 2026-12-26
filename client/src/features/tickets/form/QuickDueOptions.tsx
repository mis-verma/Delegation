import { useMemo } from 'react';
import { ToggleChip } from '../../../components/toggleChip';
import { buildQuickDueOptions } from './buildQuickDueOptions';

const sameMoment = (a: Date | null, b: Date) => !!a && a.getTime() === b.getTime();

export const QuickDueOptions = ({ value, onPick }: { value: Date | null; onPick: (date: Date) => void }) => {
  const options = useMemo(() => buildQuickDueOptions(), []);

  return (
    // One even row on a phone, so the last chip never drops onto a line of its own.
    <div className="grid grid-flow-col auto-cols-fr max-[359px]:auto-cols-auto gap-1.5 max-[359px]:gap-1 sm:flex sm:flex-wrap sm:gap-2" role="group" aria-label="Quick due dates">
      {options.map(({ label, date }) => (
        <ToggleChip key={label} on={sameMoment(value, date)} onClick={() => onPick(date)} className="min-w-0 justify-center whitespace-nowrap px-2 max-[359px]:px-1.5 sm:px-3">
          {label}
        </ToggleChip>
      ))}
    </div>
  );
};
