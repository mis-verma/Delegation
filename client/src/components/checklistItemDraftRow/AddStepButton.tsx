import { Plus } from 'lucide-react';

/** Last row of a list of steps. */
export const AddStepButton = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-b-xl px-3 text-sm font-display font-semibold text-primary-600 outline-none transition-colors duration-150 ease-out hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed dark:text-primary-300"
  >
    <Plus className="size-4 shrink-0" aria-hidden />
    Add step
  </button>
);
