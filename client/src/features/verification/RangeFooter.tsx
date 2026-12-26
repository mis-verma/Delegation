import { Button } from '../../components';
import { nextRange, rangeText, type RangeDays } from './approvalBoard';

interface RangeFooterProps {
  days: RangeDays;
  loading: boolean;
  onChange: (days: RangeDays) => void;
}

/** Says how far back the list goes, and opens the next step. */
export const RangeFooter = ({ days, loading, onChange }: RangeFooterProps) => {
  const older = nextRange(days);
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-1 t-meta font-display text-text-muted">
      <span>{rangeText(days)}</span>
      {older && (
        <Button variant="ghost" size="sm" className="pointer-coarse:h-11" isLoading={loading} onClick={() => onChange(older)}>
          Show older
        </Button>
      )}
    </div>
  );
};
