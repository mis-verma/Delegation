import { Pencil, Trash2, X } from 'lucide-react';
import { Button } from '../../components';

interface CategorySelectBarProps {
  count: number;
  allShown: boolean;
  isDeleting: boolean;
  onToggleAll: () => void;
  onEdit: () => void;
  onDelete?: () => void;
  onClose: () => void;
}

const BUTTON = 'pointer-coarse:h-11';

/** Stays in reach at the bottom while categories are being picked. */
export const CategorySelectBar = ({ count, allShown, isDeleting, onToggleAll, onEdit, onDelete, onClose }: CategorySelectBarProps) => (
  <div
    role="region"
    aria-label="Actions for the picked categories"
    className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-30 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3 duration-200 ease-out animate-in fade-in-0 slide-in-from-bottom-2 md:bottom-3"
  >
    <span className="t-card font-display font-bold tabular-nums text-text max-sm:flex-1" aria-live="polite">{count ? `${count} picked` : 'Tap to pick'}</span>
    <Button type="button" variant="ghost" size="sm" onClick={onToggleAll} className={BUTTON}>{allShown ? 'Clear all' : 'Pick all'}</Button>
    <div className="flex items-center gap-2 max-sm:w-full sm:ml-auto">
      <Button type="button" variant="primary" size="sm" disabled={count === 0} onClick={onEdit} className={`${BUTTON} max-sm:flex-1`}>
        <Pencil aria-hidden />
        Edit
      </Button>
      {onDelete && (
        <Button type="button" variant="danger" size="sm" disabled={count === 0} isLoading={isDeleting} onClick={onDelete} className={`${BUTTON} max-sm:flex-1`}>
          {!isDeleting && <Trash2 aria-hidden />}
          Delete
        </Button>
      )}
      <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isDeleting} className={`${BUTTON} max-sm:flex-1`}>
        <X aria-hidden />
        Done
      </Button>
    </div>
  </div>
);
