import type { ReactNode } from 'react';
import { Eye } from 'lucide-react';
import type { ChecklistExhibitionReset, ChecklistRecurrence } from '../../../../api/checklistDefinitions';
import { BuilderColumns, BuilderSection } from './BuilderSection';
import { isTimedRecurrence } from './scheduleWindow';
import { STEPS } from './builderModel';
import { staysOpenFor } from '../../recurrenceRegistry';
import type { ExhibitionDraft } from './exhibitionRange';
import { CriticalCard } from './CriticalCard';
import { HowLongCard } from './HowLongCard';
import { OpenHoursCard } from './OpenHoursCard';
import { RepeatsCard } from './RepeatsCard';
import { ScheduleSummary } from './ScheduleSummary';
import { StoresCard } from './StoresCard';

const TONE = STEPS[1].tone;

interface BuilderSchedulePanelProps {
  storeIds: string[];
  onStoreIdsChange: (ids: string[]) => void;
  recurrence: ChecklistRecurrence;
  onRecurrenceChange: (value: ChecklistRecurrence) => void;
  startDate: string;
  onStartDateChange: (value: string) => void;
  opensTime: string;
  onOpensTimeChange: (value: string) => void;
  cutoffTime: string;
  onCutoffTimeChange: (value: string) => void;
  lateUntilTime: string;
  onLateUntilTimeChange: (value: string) => void;
  activeWeekdays: number[];
  onActiveWeekdaysChange: (days: number[]) => void;
  occurrenceDays: number[];
  onOccurrenceDaysChange: (days: number[]) => void;
  endDate: string;
  onEndDateChange: (value: string) => void;
  exhibitions: ExhibitionDraft[];
  onExhibitionsChange: (rows: ExhibitionDraft[]) => void;
  exhibitionReset: ChecklistExhibitionReset;
  onExhibitionResetChange: (value: ChecklistExhibitionReset) => void;
  earlyDays: number;
  onEarlyDaysChange: (value: number) => void;
  lateDays: number;
  onLateDaysChange: (value: number) => void;
  staysOpen: boolean;
  onStaysOpenChange: (value: boolean) => void;
  isCritical: boolean;
  onCriticalChange: (value: boolean) => void;
  headGraceDays: number;
  onHeadGraceDaysChange: (value: number) => void;
  definitionId?: string;
  includeOnLeave: boolean;
  onIncludeOnLeaveChange: (value: boolean) => void;
  /** Adds a store without leaving the step. */
  quickAdd?: ReactNode;
}

export const BuilderSchedulePanel = (props: BuilderSchedulePanelProps) => {
  const { storeIds, recurrence, startDate, endDate, activeWeekdays, occurrenceDays, exhibitions, exhibitionReset, opensTime, cutoffTime, includeOnLeave } = props;
  const isDaily = recurrence === 'DAILY';
  const staysOpen = staysOpenFor(recurrence, props.staysOpen);
  const hasRoster = isDaily && exhibitions.length > 0;

  return (
    <BuilderColumns
      label="Schedule summary"
      aside={
        <BuilderSection title="How it will run" icon={Eye} tone={TONE}>
          <ScheduleSummary {...props} />
        </BuilderSection>
      }
    >
      <StoresCard storeIds={storeIds} onChange={props.onStoreIdsChange} tone={TONE} quickAdd={props.quickAdd} />
      <RepeatsCard
        recurrence={recurrence}
        onRecurrenceChange={props.onRecurrenceChange}
        activeWeekdays={activeWeekdays}
        onActiveWeekdaysChange={props.onActiveWeekdaysChange}
        occurrenceDays={occurrenceDays}
        onOccurrenceDaysChange={props.onOccurrenceDaysChange}
        staysOpen={props.staysOpen}
        onStaysOpenChange={props.onStaysOpenChange}
        tone={TONE}
      />
      {!hasRoster && (
        <OpenHoursCard
          recurrence={recurrence}
          startDate={startDate}
          onStartDateChange={props.onStartDateChange}
          opensTime={opensTime}
          onOpensTimeChange={props.onOpensTimeChange}
          cutoffTime={cutoffTime}
          onCutoffTimeChange={props.onCutoffTimeChange}
          lateUntilTime={props.lateUntilTime}
          onLateUntilTimeChange={props.onLateUntilTimeChange}
          earlyDays={props.earlyDays}
          onEarlyDaysChange={props.onEarlyDaysChange}
          lateDays={props.lateDays}
          onLateDaysChange={props.onLateDaysChange}
          staysOpen={staysOpen}
          tone={TONE}
        />
      )}
      {!isTimedRecurrence(recurrence) && !staysOpen && (
        <CriticalCard
          isCritical={props.isCritical}
          onCriticalChange={props.onCriticalChange}
          headGraceDays={props.headGraceDays}
          onHeadGraceDaysChange={props.onHeadGraceDaysChange}
          tone={TONE}
        />
      )}
      {isDaily && (
        <HowLongCard
          startDate={startDate}
          endDate={endDate}
          onEndDateChange={props.onEndDateChange}
          activeWeekdays={activeWeekdays}
          onActiveWeekdaysChange={props.onActiveWeekdaysChange}
          exhibitions={exhibitions}
          onExhibitionsChange={props.onExhibitionsChange}
          exhibitionReset={exhibitionReset}
          onExhibitionResetChange={props.onExhibitionResetChange}
          includeOnLeave={includeOnLeave}
          onIncludeOnLeaveChange={props.onIncludeOnLeaveChange}
          storeIds={storeIds}
          definitionId={props.definitionId}
          tone={TONE}
        />
      )}
    </BuilderColumns>
  );
};
