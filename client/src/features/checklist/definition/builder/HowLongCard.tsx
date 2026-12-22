import { useState } from 'react';
import { CalendarOff, CalendarRange, Repeat, Tent } from 'lucide-react';
import { DatePicker, Segmented, ToggleChip } from '../../../../components';
import type { ChecklistExhibitionReset } from '../../../../api/checklistDefinitions';
import { BuilderField, BuilderSection } from './BuilderSection';
import { ChoiceTiles, type ChoiceOption } from './ChoiceTile';
import { BLANK_EXHIBITION, rangeProblem, summariseRange, type ExhibitionDraft } from './exhibitionRange';
import { EXHIBITION_RESET_COPY, EXHIBITION_RESET_OPTIONS } from './exhibitionReset';
import { ExhibitionRoster } from './ExhibitionRoster';
import { RosterShare } from './RosterShare';
import { ScheduleNote } from './ScheduleNote';
import { SettingSwitch } from './SettingRow';
import { parseDateStr, toDateStr } from './scheduleDates';

type Ending = 'never' | 'date' | 'exhibitions';

const ENDINGS: readonly ChoiceOption<Ending>[] = [
  { value: 'never', label: 'Keeps going', hint: 'Until you pause it', icon: Repeat },
  { value: 'date', label: 'Stops on a date', hint: 'A new one each day till then', icon: CalendarOff },
  { value: 'exhibitions', label: 'Exhibitions', hint: 'Only on exhibition days', icon: Tent },
];

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const QUICK_LENGTHS = [3, 4, 5] as const;

const addDays = (value: string, n: number): string => {
  const d = parseDateStr(value);
  if (!d) return '';
  d.setDate(d.getDate() + n);
  return toDateStr(d);
};

interface HowLongCardProps {
  startDate: string;
  endDate: string;
  onEndDateChange: (value: string) => void;
  activeWeekdays: number[];
  onActiveWeekdaysChange: (days: number[]) => void;
  exhibitions: ExhibitionDraft[];
  onExhibitionsChange: (rows: ExhibitionDraft[]) => void;
  exhibitionReset: ChecklistExhibitionReset;
  onExhibitionResetChange: (value: ChecklistExhibitionReset) => void;
  includeOnLeave: boolean;
  onIncludeOnLeaveChange: (value: boolean) => void;
  storeIds: string[];
  definitionId?: string;
  tone: string;
}

export const HowLongCard = ({
  startDate, endDate, onEndDateChange, activeWeekdays, onActiveWeekdaysChange, exhibitions, onExhibitionsChange,
  exhibitionReset, onExhibitionResetChange, includeOnLeave, onIncludeOnLeaveChange, storeIds, definitionId, tone,
}: HowLongCardProps) => {
  const hasRoster = exhibitions.length > 0;
  const [wantsDate, setWantsDate] = useState(false);
  // Switching away and back must not cost anyone a typed-in roster, or the days they had picked before it.
  const [lastRoster, setLastRoster] = useState<ExhibitionDraft[]>([]);
  const [beforeRoster, setBeforeRoster] = useState<{ weekdays: number[]; onLeave: boolean } | null>(null);
  const ending: Ending = hasRoster ? 'exhibitions' : endDate || wantsDate ? 'date' : 'never';
  const range = summariseRange(startDate, endDate, activeWeekdays);
  const rangeError = hasRoster ? null : rangeProblem(range);

  const openRoster = (rows: ExhibitionDraft[]) => {
    setBeforeRoster({ weekdays: activeWeekdays, onLeave: includeOnLeave });
    onActiveWeekdaysChange(EVERY_DAY);
    onIncludeOnLeaveChange(true);
    onExhibitionsChange(rows);
  };

  const closeRoster = (keep: ExhibitionDraft[]) => {
    setLastRoster(keep);
    onExhibitionsChange([]);
    if (!beforeRoster) return;
    onActiveWeekdaysChange(beforeRoster.weekdays);
    onIncludeOnLeaveChange(beforeRoster.onLeave);
    setBeforeRoster(null);
  };

  const choose = (next: Ending) => {
    if (next === ending) return;
    if (next === 'exhibitions') {
      openRoster(lastRoster.length > 0 ? lastRoster : [{ ...BLANK_EXHIBITION, start: endDate ? startDate : '', end: endDate }]);
      return;
    }
    if (hasRoster) closeRoster(exhibitions);
    setWantsDate(next === 'date');
    if (next === 'never') onEndDateChange('');
  };

  const changeRows = (rows: ExhibitionDraft[]) => {
    if (rows.length > 0) { onExhibitionsChange(rows); return; }
    closeRoster([]);
    setWantsDate(false);
    onEndDateChange('');
  };

  const only = exhibitions.length === 1 ? exhibitions[0] : null;
  const firstDay = only?.start || startDate;

  return (
    <BuilderSection title="How long" icon={CalendarRange} tone={tone}>
      <ChoiceTiles label="How long it runs" options={ENDINGS} value={ending} tone={tone} onChange={choose} className="grid-cols-1 @lg/step:grid-cols-3" />

      {!hasRoster && <RosterShare storeIds={storeIds} definitionId={definitionId} rows={[]} activeWeekdays={activeWeekdays} onUse={openRoster} />}

      {ending === 'date' && (
        <div className="flex flex-col gap-2">
          <div className="@lg/step:max-w-xs">
            <BuilderField label="Last day">
              <DatePicker
                value={parseDateStr(endDate)}
                onChange={(d) => { setWantsDate(true); onEndDateChange(d ? toDateStr(d) : ''); }}
                minDate={parseDateStr(startDate) ?? undefined}
                placeholder="Pick the last day"
                className="w-full"
                triggerClassName="w-full"
              />
            </BuilderField>
          </div>
          {rangeError && <ScheduleNote tone="danger">{rangeError}</ScheduleNote>}
          {!endDate && <ScheduleNote>Until you pick one, it keeps going.</ScheduleNote>}
          {range.status === 'ok' && (
            <ScheduleNote>
              Makes {range.runDays} {range.runDays === 1 ? 'checklist' : 'checklists, one a day'}. For an exhibition that should stay on one checklist, pick Exhibitions; your dates carry over.
            </ScheduleNote>
          )}
        </div>
      )}

      {hasRoster && (
        <div className="flex flex-col gap-4">
          <BuilderField label="New checklist">
            <Segmented label="New checklist" value={exhibitionReset} onChange={onExhibitionResetChange} options={EXHIBITION_RESET_OPTIONS} className="self-start" />
            <ScheduleNote>{EXHIBITION_RESET_COPY[exhibitionReset].note}</ScheduleNote>
          </BuilderField>
          <ExhibitionRoster rows={exhibitions} onChange={changeRows} activeWeekdays={activeWeekdays} />
          {only && firstDay && (
            <div role="group" aria-label="How many days" className="flex flex-wrap items-center gap-2">
              <span className="t-label">Runs for</span>
              {QUICK_LENGTHS.map((n) => (
                <ToggleChip key={n} on={!!only.start && only.end === addDays(only.start, n - 1)} onClick={() => onExhibitionsChange([{ ...only, start: firstDay, end: addDays(firstDay, n - 1) }])}>
                  {n} days
                </ToggleChip>
              ))}
            </div>
          )}
          <RosterShare storeIds={storeIds} definitionId={definitionId} rows={exhibitions} activeWeekdays={activeWeekdays} onUse={onExhibitionsChange} />
        </div>
      )}

      <div className="border-t border-border/60 pt-1 *:pb-0">
        <SettingSwitch
          id="schedule-on-leave"
          label="Include people on leave or travel"
          hint={includeOnLeave ? 'They get this checklist too, for staff away at an exhibition.' : 'They are skipped on those days.'}
          checked={includeOnLeave}
          onChange={onIncludeOnLeaveChange}
        />
      </div>
    </BuilderSection>
  );
};
