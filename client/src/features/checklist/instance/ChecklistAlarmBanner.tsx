import { useState } from 'react';
import { AlarmClock, BellOff, ChevronDown, Volume2, VolumeX } from 'lucide-react';
import { useMatch, useNavigate } from 'react-router';
import { Button, Dropdown, NoticeBanner } from '../../../components';
import { useNow } from '../../../lib/useNow';
import { useMyChecklistAlarmsQuery, useSnoozeAlarmMutation } from '../hook';
import { describeInstanceEnd } from '../checklistDisplay';
import type { AlarmSnoozeChoice, ChecklistAlarm } from '../../../api/checklistInstances';
import { useAlarmMuted, useAlarmRings } from './useAlarmTone';
import { ChecklistAlarmScreen } from './ChecklistAlarmScreen';

const SNOOZE_LABEL: Record<AlarmSnoozeChoice, string> = {
  '10m': 'For 10 min',
  '30m': 'For 30 min',
  '2h': 'For 2 hours',
  tomorrow: 'Until tomorrow',
};

const clockOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });

const questionsOpen = (n: number) => `${n} ${n === 1 ? 'question is' : 'questions are'} still open.`;

const ALARM_LINES: readonly { applies: (a: ChecklistAlarm) => boolean; text: (a: ChecklistAlarm) => string }[] = [
  { applies: (a) => a.asHead, text: (a) => `is critical and your team missed it. You can complete it until ${describeInstanceEnd(new Date(a.closesAt).getTime())}.` },
  { applies: (a) => a.late && a.staysOpen, text: () => 'is overdue. It stays open until you submit it, and it will count as filled late.' },
  { applies: (a) => a.late, text: (a) => `is overdue. You can still finish it until ${describeInstanceEnd(new Date(a.closesAt).getTime())}, and it will count as filled late.` },
  { applies: (a) => a.kind === 'CLOSING', text: (a) => `closes at ${clockOf(a.deadlineAt)}.` },
  { applies: () => true, text: () => 'is due today.' },
];

const alarmLine = (alarm: ChecklistAlarm) => ALARM_LINES.find((line) => line.applies(alarm))!.text(alarm);

// Most urgent first: a run about to close, then overdue ones, then ones due today; earliest end first within each.
const URGENCY = (a: ChecklistAlarm) => (a.kind === 'CLOSING' ? 0 : a.late ? 1 : 2);
const byUrgency = (a: ChecklistAlarm, b: ChecklistAlarm) => URGENCY(a) - URGENCY(b) || a.closesAt.localeCompare(b.closesAt);

const ACTION_CLASS = 'pointer-coarse:min-h-11 max-sm:flex-1';
const MUTE_CLASS = 'shrink-0 px-0 size-9 pointer-coarse:size-11 text-danger hover:bg-danger/10 hover:text-danger focus-visible:ring-danger/30';

export const ChecklistAlarmBanner = () => {
  const navigate = useNavigate();
  const now = useNow(30_000);
  const { data: alarms } = useMyChecklistAlarmsQuery();
  const snooze = useSnoozeAlarmMutation();
  const [showAll, setShowAll] = useState(false);
  // The run being filled already shows its own deadline, so its alarm doesn't sit on top of it.
  const openRunId = useMatch('/checklists/:id')?.params.id;

  const ringing = (alarms ?? [])
    .filter((a) => !a.snoozedUntil && new Date(a.closesAt).getTime() > now && a.instanceId !== openRunId)
    .sort(byUrgency);
  const [muted, setMuted] = useAlarmMuted();
  const onScreen = useAlarmRings(ringing, now);
  if (!ringing.length) return null;

  const shown = showAll ? ringing : ringing.slice(0, 1);
  const hidden = ringing.length - shown.length;

  return (
    <div role="alert" className="flex flex-col gap-2">
      <ChecklistAlarmScreen alarms={onScreen} now={now} />
      {shown.map((alarm, index) => (
        <NoticeBanner key={alarm.instanceId} tone="danger" icon={AlarmClock}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <p className="min-w-0">
              <span className="font-semibold">{alarm.title}</span> {alarmLine(alarm)} {questionsOpen(alarm.openItems)}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <Button size="sm" onClick={() => navigate(`/checklists/${alarm.instanceId}`)} className={ACTION_CLASS}>
                Open
              </Button>
              <Dropdown
                title="Snooze this alarm"
                align="end"
                items={alarm.snoozeChoices.map((choice) => ({
                  label: SNOOZE_LABEL[choice],
                  icon: BellOff,
                  onClick: () => snooze.mutate({ id: alarm.instanceId, choice }),
                }))}
                trigger={
                  <Button size="sm" variant="outline" disabled={snooze.isPending} className={ACTION_CLASS}>
                    Snooze
                    <ChevronDown size={16} aria-hidden="true" />
                  </Button>
                }
              />
              {index === 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setMuted(!muted)}
                  aria-pressed={muted}
                  aria-label={muted ? 'Turn alarm sound on' : 'Mute alarm sound'}
                  title={muted ? 'Turn alarm sound on' : 'Mute alarm sound'}
                  className={MUTE_CLASS}
                >
                  {muted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
                </Button>
              )}
            </div>
          </div>
        </NoticeBanner>
      ))}
      {ringing.length > 1 && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="self-start inline-flex min-h-9 pointer-coarse:min-h-11 items-center gap-1 rounded-lg px-2 t-meta font-display font-semibold text-danger transition-colors hover:bg-danger/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/30"
        >
          {showAll ? 'Show fewer alarms' : `${hidden} more ${hidden === 1 ? 'alarm' : 'alarms'} ringing`}
          <ChevronDown size={16} aria-hidden="true" className={showAll ? 'rotate-180 transition-transform' : 'transition-transform'} />
        </button>
      )}
    </div>
  );
};
