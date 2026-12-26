import { AlarmClock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconChip } from '../../../components';
import { formatCountdown, instanceClosing, instanceLateUntilLabel } from '../checklistDisplay';
import type { ChecklistInstance } from '../../../api/checklistInstances';

interface LateWindowBannerProps {
  instance: Pick<ChecklistInstance, 'periodStart' | 'periodEnd' | 'opensTime' | 'cutoffTime' | 'lateUntilTime' | 'lateDays'>;
  now: number;
  onFill?: () => void;
  className?: string;
}

export const LateCountdownChip = ({ instance, now }: Pick<LateWindowBannerProps, 'instance' | 'now'>) => {
  const fillBy = instanceLateUntilLabel(instance);
  if (!fillBy) return null;
  return (
    <IconChip
      icon={AlarmClock}
      tone="bg-alert"
      label={`${formatCountdown(instanceClosing(instance) - now)} left`}
     
      title={`Fill by ${fillBy}`}
    />
  );
};

export const LateWindowBanner = ({ instance, now, onFill, className }: LateWindowBannerProps) => {
  const fillBy = instanceLateUntilLabel(instance);
  if (!fillBy) return null;
  const remaining = instanceClosing(instance) - now;
  return (
    <div
      className={cn('flex flex-col gap-3 rounded-xl border border-danger/40 bg-danger/10 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4', className)}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-danger text-white" aria-hidden="true">
          <AlarmClock className="size-5" strokeWidth={2.25} />
        </span>
        <div role="alert" className="flex min-w-0 flex-col gap-0.5">
          <p className="t-card font-display font-bold text-danger">Overdue. Please fill this in now.</p>
          <p className="t-meta font-display text-text-secondary">
            {instance.lateDays ? 'The due date has passed' : 'The closing time has passed'}, but you can still fill it in until {fillBy}. It will count as filled late.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <IconChip icon={AlarmClock} tone="bg-alert" label={`${formatCountdown(remaining)} left`} />
        {onFill && (
          <button
            type="button"
            onClick={onFill}
            className="inline-flex h-11 sm:h-9 pointer-coarse:h-11 cursor-pointer items-center rounded-lg bg-danger px-4 t-meta font-display font-semibold text-white outline-none transition-colors duration-150 ease-out hover:bg-danger/90 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-danger/40"
          >
            Fill it now
          </button>
        )}
      </div>
    </div>
  );
};
