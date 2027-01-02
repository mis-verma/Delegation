import { useEffect, useRef, type ReactNode } from 'react';
import { Ellipsis, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useSlideFrom } from '../../lib/useSlideFrom';
import { CountBadge } from '../countBadge';
import { Dropdown } from '../dropdown';

export interface PageTab<T extends string> {
  value: T;
  label: string;
  /** Label under the icon on phones. */
  short?: string;
  icon: LucideIcon;
  /** How many things wait in this tab. Zero shows nothing. */
  count?: number;
}

interface PageTabsProps<T extends string> {
  label: string;
  tabs: readonly PageTab<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Tabs phones show in the bar; the rest sit behind "More" so it stays one row. Without it, all of them show. */
  phoneTabs?: readonly T[];
  /** One PageTabPanel per tab. */
  children: ReactNode;
}

const PHONE_COLS: Readonly<Record<number, string>> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5', 6: 'grid-cols-6' };

const PHONE_ACTIVE = 'bg-primary-500/10 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300 [&_svg]:stroke-[2.4]';

const TAB_CLASS = cn(
  'flex-col gap-0.5 min-h-12 px-1 py-1.5 rounded-lg text-xs font-display font-semibold max-[359px]:px-0 max-[359px]:tracking-tight',
  'max-sm:data-[state=active]:bg-primary-500/10 max-sm:dark:data-[state=active]:bg-primary-500/15 max-sm:data-[state=active]:text-primary-700 max-sm:dark:data-[state=active]:text-primary-300 max-sm:data-[state=active]:[&_svg]:stroke-[2.4]',
  'sm:flex-row sm:gap-1.5 sm:min-h-11 sm:flex-[0_0_auto] sm:px-3 lg:px-4 sm:rounded-none sm:border-b-2 sm:border-transparent sm:-mb-px sm:text-sm sm:data-[state=active]:border-primary-600 sm:dark:data-[state=active]:border-primary-400 sm:hover:border-border-hover sm:data-[state=active]:hover:border-primary-600',
);

/** The section bar of an admin page: words on a line from 640px up, icons with short words on phones. */
export const PageTabs = <T extends string>({ label, tabs, value, onChange, phoneTabs, children }: PageTabsProps<T>) => {
  // A press also moves focus to the tab, which asks for it a second time. Passing that on would add two steps to go Back.
  const asked = useRef(value);
  useEffect(() => { asked.current = value; });
  const choose = (next: T) => {
    if (next === asked.current) return;
    asked.current = next;
    onChange(next);
  };
  const slideFrom = useSlideFrom(tabs.findIndex((t) => t.value === value));
  const more = phoneTabs ? tabs.filter((t) => !phoneTabs.includes(t.value)) : [];
  const moreActive = more.find((t) => t.value === value);
  const onPhone = tabs.length - more.length + (more.length > 0 ? 1 : 0);
  const MoreIcon = moreActive?.icon ?? Ellipsis;

  return (
    <Tabs value={value} onValueChange={(next) => choose(next as T)} className="gap-4 overflow-x-clip" style={slideFrom}>
      <TabsList
        aria-label={label}
        className={cn(
          'grid w-full gap-1 h-auto rounded-xl p-1 max-[359px]:gap-0 [&>span[aria-hidden=true]]:hidden sm:flex sm:w-full sm:flex-wrap sm:gap-0 sm:rounded-none sm:border-b sm:border-border sm:bg-transparent sm:p-0 sm:ring-0 sm:overflow-visible',
          PHONE_COLS[onPhone],
        )}
      >
        {tabs.map(({ value: key, label: full, short = full, icon: Icon, count = 0 }) => (
          <TabsTrigger key={key} value={key} className={cn(TAB_CLASS, more.some((t) => t.value === key) && 'max-sm:hidden')}>
            <Icon className="size-4 sm:hidden" aria-hidden />
            <span className="max-w-full truncate sm:hidden">{short}</span>
            <span className="hidden sm:inline">{full}</span>
            {count > 0 && <CountBadge count={count} label={`${count} in ${full}`} className="max-sm:hidden" />}
          </TabsTrigger>
        ))}
        {more.length > 0 && (
          <div className="sm:hidden">
            <Dropdown
              title="More"
              items={more.map((t) => ({ label: t.label, icon: t.icon, onClick: () => choose(t.value) }))}
              trigger={
                <button
                  type="button"
                  aria-label={moreActive ? `More: ${moreActive.label}` : 'More tabs'}
                  className={cn(
                    'flex w-full flex-col items-center justify-center gap-0.5 min-h-12 px-1 py-1.5 rounded-lg t-meta font-display font-semibold text-text-muted cursor-pointer outline-none transition-[color,background-color,border-color,scale] duration-200 hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/50 active:scale-[0.985]',
                    moreActive && PHONE_ACTIVE,
                  )}
                >
                  <MoreIcon className="size-4" aria-hidden />
                  <span className="max-w-full truncate">{moreActive ? (moreActive.short ?? moreActive.label) : 'More'}</span>
                </button>
              }
            />
          </div>
        )}
      </TabsList>
      {children}
    </Tabs>
  );
};

interface PageTabPanelProps {
  value: string;
  className?: string;
  /** Stays in the page while another tab is open, for form fields that must keep their place. */
  keepMounted?: boolean;
  children: ReactNode;
}

/** Glides in from the side its tab sits on in the bar; skipped under reduced motion. */
export const PageTabPanel = ({ value, className, keepMounted, children }: PageTabPanelProps) => (
  <TabsContent value={value} forceMount={keepMounted || undefined} className={cn('tab-slide', keepMounted && 'data-[state=inactive]:hidden', className)}>
    {children}
  </TabsContent>
);
