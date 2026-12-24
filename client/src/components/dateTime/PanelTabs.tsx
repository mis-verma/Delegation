import { cn } from '@/lib/utils';

export type PickerPanel = 'date' | 'time';

interface PanelTabsProps {
  panel: PickerPanel;
  onChange: (panel: PickerPanel) => void;
  date: string | null;
  time: string | null;
}

/** The Date and Time switch on the phone sheet. It shows what is picked, and its thumb glides between the two. */
export const PanelTabs = ({ panel, onChange, date, time }: PanelTabsProps) => (
  <div className="relative grid shrink-0 grid-cols-2 rounded-xl bg-surface-hover p-1 sm:hidden">
    <span
      aria-hidden
      className={cn(
        'absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg border border-border bg-surface transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
        panel === 'time' && 'translate-x-full',
      )}
    />
    {([['date', 'Date', date], ['time', 'Time', time]] as const).map(([key, label, text]) => (
      <button
        key={key}
        type="button"
        aria-pressed={panel === key}
        onClick={() => onChange(key)}
        className="relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg px-3 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent]"
      >
        <span className="t-meta font-display font-medium leading-none text-text-muted">{label}</span>
        <span className={cn('text-sm font-display font-semibold leading-tight tabular-nums transition-colors duration-150', text && panel === key ? 'text-text' : 'text-text-secondary')}>{text ?? 'Not set'}</span>
      </button>
    ))}
  </div>
);
