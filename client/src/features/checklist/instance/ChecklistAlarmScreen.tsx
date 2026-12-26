import { useState } from 'react';
import { AlarmClock, ChevronLeft, ChevronRight, Volume2, VolumeX } from 'lucide-react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useNavigate } from 'react-router';
import { cn } from '@/lib/utils';
import { Button } from '../../../components';
import { useCloseOnBack } from '../../../lib/useCloseOnBack';
import { useSnoozeAlarmMutation } from '../hook';
import type { AlarmSnoozeChoice, ChecklistAlarm } from '../../../api/checklistInstances';
import { answerAlarms, useAlarmMuted } from './useAlarmTone';
import { useFrontLayer } from './useFrontLayer';
import { alarmAsk, alarmStatus } from './alarmStatus';

const SNOOZE_SHORT: Record<AlarmSnoozeChoice, string> = {
  '10m': '10 min',
  '30m': '30 min',
  '2h': '2 hours',
  tomorrow: 'Tomorrow',
};

const ICON_BUTTON =
  'inline-flex shrink-0 items-center justify-center size-10 pointer-coarse:size-11 rounded-full text-text-secondary transition-colors duration-200 ease-out hover:bg-danger/10 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40 disabled:opacity-40 disabled:pointer-events-none';

interface ChecklistAlarmScreenProps {
  /** The alarms whose ring is up and not yet answered, most urgent first. */
  alarms: readonly ChecklistAlarm[];
  now: number;
}

/**
 * The full-screen alarm, like a phone's alarm clock: the whole checklist name, how long is left, every open question,
 * and Open / Snooze. The tone loops until one of them is tapped; "Not now" brings it back on the next ring.
 */
export const ChecklistAlarmScreen = ({ alarms, now }: ChecklistAlarmScreenProps) => {
  const navigate = useNavigate();
  const snooze = useSnoozeAlarmMutation();
  const [muted, setMuted] = useAlarmMuted();
  const [pageId, setPageId] = useState<string | null>(null);
  const open = alarms.length > 0;

  const notNow = () => answerAlarms(alarms.map((a) => a.instanceId));
  useCloseOnBack(open, notNow);
  const layer = useFrontLayer(open, '[data-alarm-screen]');
  if (!open) return null;

  const index = Math.max(0, alarms.findIndex((a) => a.instanceId === pageId));
  const alarm = alarms[index];
  const { headline, detail } = alarmStatus(alarm, now);
  const moreQuestions = alarm.openItems - alarm.openQuestions.length;
  const go = (step: number) => setPageId(alarms[(index + step + alarms.length) % alarms.length].instanceId);

  const openRun = () => {
    answerAlarms([alarm.instanceId]);
    navigate(`/checklists/${alarm.instanceId}`);
  };
  const snoozeFor = (choice: AlarmSnoozeChoice) =>
    snooze.mutate({ id: alarm.instanceId, choice }, { onSuccess: () => answerAlarms([alarm.instanceId]) });

  return (
    <DialogPrimitive.Root key={layer} open onOpenChange={(next) => !next && notNow()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          data-alarm-screen
          role="alertdialog"
          aria-modal="true"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).querySelector<HTMLElement>('[data-alarm-open]')?.focus({ preventScroll: true });
          }}
          className="fixed inset-0 z-[85] flex flex-col bg-surface text-text outline-none animate-in fade-in duration-200 motion-reduce:animate-none"
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-danger/15 to-transparent dark:from-danger/20" />

          <div className="relative mx-auto flex w-full max-w-2xl shrink-0 items-center justify-between gap-2 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-6 sm:pt-5">
            <span className="inline-flex min-w-0 items-center gap-1.5 t-meta font-display font-semibold text-danger">
              <AlarmClock size={14} aria-hidden="true" className="shrink-0" />
              <span className="truncate max-[359px]:sr-only">Checklist alarm</span>
            </span>
            <div className="flex shrink-0 items-center gap-1">
              {alarms.length > 1 && (
                <>
                  <button type="button" onClick={() => go(-1)} aria-label="Previous alarm" className={ICON_BUTTON}>
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <span className="t-meta whitespace-nowrap tabular-nums text-text-secondary" aria-live="polite">
                    {index + 1} of {alarms.length}
                  </span>
                  <button type="button" onClick={() => go(1)} aria-label="Next alarm" className={ICON_BUTTON}>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setMuted(!muted)}
                aria-pressed={muted}
                aria-label={muted ? 'Turn alarm sound on' : 'Mute alarm sound'}
                title={muted ? 'Turn alarm sound on' : 'Mute alarm sound'}
                className={ICON_BUTTON}
              >
                {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
              </button>
            </div>
          </div>

          {/* Hero and questions scroll as one, so a short phone still reads every question; the actions stay put. */}
          <div className="relative flex flex-1 min-h-0 flex-col sm:justify-center">
            <div className="min-h-0 overflow-y-auto custom-scrollbar max-sm:flex-1">
              <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-3 sm:px-6 sm:py-4">
                <div className="flex flex-col items-center gap-2 text-center sm:gap-3">
                  <span className="relative flex size-14 sm:size-20 items-center justify-center rounded-full bg-alert text-white">
                    {!muted && <span aria-hidden="true" className="absolute inset-0 rounded-full bg-danger/20 animate-ping motion-reduce:hidden" />}
                    <AlarmClock className="relative size-7 sm:size-10" aria-hidden="true" />
                  </span>
                  <p className="t-figure font-figure font-extrabold tabular-nums text-danger">{headline}</p>
                  <p className="t-card font-display font-semibold text-text">{alarmAsk(alarm)}</p>
                  <DialogPrimitive.Title className="t-title font-display font-bold break-words">{alarm.title}</DialogPrimitive.Title>
                  <DialogPrimitive.Description className="max-w-prose text-sm text-text-secondary">{detail}</DialogPrimitive.Description>
                </div>

                <section aria-labelledby="alarm-questions" className="flex flex-col gap-2 rounded-2xl border border-border bg-surface-hover/40 p-3 sm:p-4">
                  <h3 id="alarm-questions" className="t-card font-display font-bold">
                    {alarm.openItems} {alarm.openItems === 1 ? 'question' : 'questions'} still open
                  </h3>
                  <ol className="flex flex-col gap-1.5">
                    {alarm.openQuestions.map((label, i) => (
                      <li key={`${i}-${label}`} className="flex items-start gap-2 text-sm">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-alert t-meta font-semibold tabular-nums text-white">
                          {i + 1}
                        </span>
                        <span className="min-w-0 break-words pt-0.5">{label}</span>
                      </li>
                    ))}
                    {moreQuestions > 0 && (
                      <li className="t-meta text-text-secondary">and {moreQuestions} more in the checklist</li>
                    )}
                  </ol>
                </section>
              </div>
            </div>

            <div className="relative mx-auto flex w-full max-w-2xl shrink-0 flex-col gap-3 px-4 pt-3 pb-[max(1rem,var(--safe-bottom))] sm:px-6 sm:pb-6">
              <Button data-alarm-open size="lg" onClick={openRun} className="h-12 w-full text-base">
                Open checklist
              </Button>
              {alarm.snoozeChoices.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="t-meta font-display font-semibold text-text-secondary">Snooze</span>
                  <div className={cn('grid gap-2', alarm.snoozeChoices.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4')}>
                    {alarm.snoozeChoices.map((choice) => (
                      <Button
                        key={choice}
                        variant="outline"
                        disabled={snooze.isPending}
                        onClick={() => snoozeFor(choice)}
                        className="w-full px-2"
                      >
                        {SNOOZE_SHORT[choice]}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
              <Button variant="ghost" onClick={notNow} className="self-center">
                Not now, remind me at the next ring
              </Button>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};
