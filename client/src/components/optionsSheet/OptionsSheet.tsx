import type { ReactNode } from 'react';
import { CountBadge } from '../countBadge';
import { ListFilter, SlidersHorizontal, X, Check, RotateCcw, FileDown, type LucideIcon } from 'lucide-react';
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription, DialogClose } from '@/components/ui/dialog';
import { Button } from '../button';
import { useDraggableDialog } from '../modal/useDraggableDialog';

const HEADING_CLASS = 'flex items-center gap-1.5 sm:gap-2 t-meta sm:text-sm font-medium text-text-muted sm:text-text-secondary';

/** `icon` is optional: text-only sections (no decorative glyph) read cleaner on dense phone sheets. */
export const OptionSection = ({ icon: Icon, label, children, aside }: { icon?: LucideIcon; label: string; children: ReactNode; aside?: ReactNode }) => (
  <section className="flex flex-col gap-2 min-w-0">
    <div className="flex items-center justify-between gap-2">
      <span className={HEADING_CLASS}>
        {Icon && (
          <span className="flex items-center justify-center size-6 rounded-md bg-primary-500/10 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300 shrink-0">
            <Icon size={14} strokeWidth={2.4} />
          </span>
        )}
        {label}
      </span>
      {aside}
    </div>
    {children}
  </section>
);

const OPTION_TONES = [
  'bg-primary-800 dark:from-primary-400 dark:to-primary-600',
  'bg-coral-400',
  'bg-success',
  'bg-warning',
  'bg-status-approve',
  'bg-info',
] as const;

const toneAt = (index: number) => OPTION_TONES[index % OPTION_TONES.length];

const OptionGlyph = ({ icon: Icon, tone, className = 'size-8 rounded-lg' }: { icon: LucideIcon; tone: string; className?: string }) => (
  <span className={`flex items-center justify-center shrink-0 text-white ${tone} ${className}`}>
    <Icon className="size-4" strokeWidth={2.4} />
  </span>
);

export const OptionSegmented = <T extends string>({ options, value, onChange }: {
  options: { value: T; label: string; icon: LucideIcon }[];
  value: T;
  onChange: (v: T) => void;
}) => (
  <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
    {options.map(({ value: v, label, icon }, index) => {
      const active = v === value;
      return (
        <button
          key={v}
          type="button"
          aria-pressed={active}
          onClick={() => onChange(v)}
          className={`relative flex items-center gap-2 h-10 pointer-coarse:h-11 min-w-0 pl-1.5 pr-2 rounded-lg border text-left t-meta sm:text-xs font-display font-semibold transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.98] [-webkit-tap-highlight-color:transparent] ${
            active
              ? 'border-primary-600 dark:border-primary-400 bg-primary-500/10 dark:bg-primary-500/15 text-primary-800 dark:text-primary-100'
              : 'border-border/60 dark:border-white/[0.08] bg-surface text-text-secondary hover:border-primary-400/60'
          }`}
        >
          <OptionGlyph icon={icon} tone={toneAt(index)} className="size-7 rounded-md" />
          <span className="min-w-0 flex-1 truncate leading-tight">{label}</span>
          {active && (
            <span className="flex shrink-0 items-center justify-center size-4 rounded-full bg-primary-600 dark:bg-primary-400 text-white">
              <Check size={10} strokeWidth={3.5} />
            </span>
          )}
        </button>
      );
    })}
  </div>
);

export const OptionSelect = <K extends string>({ labels, icons, value, onChange }: {
  labels: Record<K, string>;
  icons: Record<K, LucideIcon>;
  value: K;
  onChange: (key: K) => void;
}) => (
  <div className="flex flex-wrap gap-2" role="group">
    {(Object.keys(labels) as K[]).map((key, index) => (
      <ChoiceChip
        key={key}
        active={value === key}
        onClick={() => onChange(key)}
        lead={<OptionGlyph icon={icons[key]} tone={toneAt(index)} className="size-5 sm:size-6 rounded-full" />}
      >
        {labels[key]}
      </ChoiceChip>
    ))}
  </div>
);

export const ChoiceChip = ({ active, onClick, lead, children }: { active: boolean; onClick: () => void; lead?: ReactNode; children: ReactNode }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 h-8 pointer-coarse:h-11 ${lead ? 'pl-1' : 'pl-3'} pr-3 rounded-full border t-meta font-semibold transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985] [-webkit-tap-highlight-color:transparent] ${
      active
        ? 'border-primary-600 dark:border-primary-400 bg-primary-500/10 dark:bg-primary-500/15 text-primary-800 dark:text-primary-100'
        : 'border-border/60 dark:border-white/[0.08] bg-surface text-text-secondary hover:border-primary-400/60'
    }`}
  >
    {lead}
    <span className="truncate max-w-[12rem]">{children}</span>
    {active && <Check size={14} strokeWidth={3} className="text-primary-700 dark:text-primary-200 -mr-0.5 shrink-0" />}
  </button>
);

export const ChoiceIcon = ({ icon: Icon, tone }: { icon: LucideIcon; tone: string }) => (
  <span className={`flex items-center justify-center size-5 sm:size-6 rounded-full text-white shrink-0 ${tone}`}>
    <Icon className="size-2.5 sm:size-3" strokeWidth={2.75} />
  </span>
);

export const ChoiceWrap = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap gap-2">{children}</div>;

export const ChoiceClear = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="t-meta font-semibold text-text-muted hover:text-danger px-1.5 py-0.5 pointer-coarse:min-h-11 pointer-coarse:px-3 rounded cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
  >
    Clear
  </button>
);

interface OptionsSheetProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  activeCount: number;
  subtitle: ReactNode;
  onReset: () => void;
  canReset: boolean;
  onExport?: () => void;
  showLabel: string;
  triggerLabel?: string;
  /** true: never show the label; 'phone': hide it below `sm`, where the count sits beside the icon. */
  iconOnly?: boolean | 'phone';
  /** Sheet heading; defaults to "Filter and sort". */
  title?: string;
  children: ReactNode;
}

export const OptionsSheet = ({
  isOpen, setIsOpen, activeCount, subtitle, onReset, canReset, onExport, showLabel, triggerLabel, iconOnly = false, title = 'Filter and sort', children,
}: OptionsSheetProps) => {
  const shownLabel = iconOnly === true ? undefined : triggerLabel;
  const { contentRef, isDragging, style: dragStyle, handleProps: dragHandleProps } = useDraggableDialog(isOpen, true);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <span className="relative inline-flex shrink-0 -m-1 p-1">
        <DialogTrigger asChild>
          <Button
            variant="secondary"
            size="sm"
            title={triggerLabel ?? 'Options'}
            aria-label={activeCount > 0 ? `${triggerLabel ?? 'Options'}, ${activeCount} active` : (triggerLabel ?? 'Options')}
            className={`group shrink-0 rounded-xl border transition-colors duration-150 ${shownLabel ? `h-9 pointer-coarse:h-11 gap-1.5 px-3 font-display font-semibold ${iconOnly === 'phone' ? 'max-sm:h-11 max-sm:min-w-11' : ''}` : 'size-11 sm:size-9 pointer-coarse:size-11 p-0'} ${activeCount > 0 ? 'border-primary-500/40 bg-primary-500/10 text-primary-700 hover:bg-primary-500/15 dark:text-primary-300' : 'border-border bg-surface text-text-secondary hover:border-border-hover hover:bg-surface hover:text-text'}`}
          >
            <ListFilter size={shownLabel ? 16 : 18} strokeWidth={2.25} aria-hidden="true" />
            {shownLabel && <span className={iconOnly === 'phone' ? 'max-sm:hidden' : undefined}>{shownLabel}</span>}
            {shownLabel && activeCount > 0 && (
              <span className="flex min-w-5 items-center justify-center rounded-full bg-primary-600 px-1.5 t-meta font-bold tabular-nums text-white dark:bg-primary-400 dark:text-primary-950">{activeCount}</span>
            )}
          </Button>
        </DialogTrigger>
        {!shownLabel && (
          <CountBadge
            count={activeCount}
            label={`${activeCount} ${activeCount === 1 ? 'option' : 'options'} on`}
            className="pointer-events-none absolute -right-0.5 -top-0.5 h-4 min-w-4"
          />
        )}
      </span>

      <DialogContent
        ref={contentRef}
        style={dragStyle}
        showCloseButton={false}
        overlayClassName="bg-black/30"
        className={
          'bg-surface sm:max-w-2xl flex flex-col gap-0 p-0 sm:p-0 overflow-hidden max-h-[88dvh] sm:max-h-[85vh] ' +
          'data-[state=open]:duration-150 data-[state=closed]:duration-100 ' +
          'data-[state=open]:ease-[cubic-bezier(0.16,1,0.3,1)] data-[state=closed]:ease-[cubic-bezier(0.7,0,0.84,0)]' +
          (isDragging ? ' select-none' : '')
        }
      >
        <div
          {...dragHandleProps}
          className={`shrink-0 flex items-center gap-3 px-5 py-3.5 border-b border-border/60 ${isDragging ? 'sm:cursor-grabbing sm:touch-none' : 'sm:cursor-grab sm:touch-none'}`}
        >
          <span className="flex items-center justify-center size-9 sm:size-10 rounded-xl bg-primary-500/10 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300 shrink-0">
            <SlidersHorizontal className="size-[18px] sm:size-5" strokeWidth={2.25} />
          </span>
          <div className="flex-1 min-w-0">
            <DialogTitle className="text-base sm:text-lg font-display font-semibold text-text tracking-tight">{title}</DialogTitle>
            <DialogDescription className="t-meta font-medium text-text-muted tabular-nums">{subtitle}</DialogDescription>
          </div>
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Close"
              className="flex items-center justify-center size-9 pointer-coarse:size-11 -mr-1.5 rounded-full text-text-muted hover:text-text hover:bg-surface-hover active:bg-surface-hover cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent]"
            >
              <X size={18} strokeWidth={2.5} />
            </button>
          </DialogClose>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-5 flex flex-col gap-6">
          {children}
        </div>

        <div className="shrink-0 flex items-center gap-2 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4 border-t border-border/60">
          <button
            type="button"
            onClick={onReset}
            disabled={!canReset}
            className="inline-flex items-center gap-1.5 h-11 sm:h-10 px-2.5 rounded-lg t-meta font-display font-semibold text-text-muted hover:text-danger disabled:opacity-40 disabled:hover:text-text-muted disabled:cursor-not-allowed cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 transition-colors"
          >
            <RotateCcw size={14} strokeWidth={2.5} />
            Reset
          </button>
          <div className="flex-1" />
          {onExport && (
            <Button
              variant="outline"
              size="sm"
              className="h-11 sm:h-10"
              aria-label="Export"
              onClick={() => { setIsOpen(false); onExport(); }}
            >
              <FileDown size={16} />
              <span className="hidden sm:inline">Export</span>
            </Button>
          )}
          <DialogClose asChild>
            <Button variant="primary" size="sm" className="h-11 sm:h-10 px-5 max-sm:bg-primary-700 dark:max-sm:bg-primary-500 max-sm:text-white font-display">
              {showLabel}
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
};
