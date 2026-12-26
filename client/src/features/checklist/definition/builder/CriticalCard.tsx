import { ShieldAlert } from 'lucide-react';
import { Collapse } from '../../../../components/collapse';
import { BuilderSection } from './BuilderSection';
import { DayCountInput } from './DayWindowFields';
import { SettingSwitch } from './SettingRow';

interface CriticalCardProps {
  isCritical: boolean;
  onCriticalChange: (value: boolean) => void;
  headGraceDays: number;
  onHeadGraceDaysChange: (value: number) => void;
  tone: string;
}

/** Weekly and longer checklists only: lets the department head step in when the team misses one. */
export const CriticalCard = ({ isCritical, onCriticalChange, headGraceDays, onHeadGraceDaysChange, tone }: CriticalCardProps) => (
  <BuilderSection title="If it is missed" icon={ShieldAlert} tone={tone}>
    <div className="-my-3 flex flex-col">
      <SettingSwitch
        id="schedule-critical"
        label="Critical checklist"
        hint={isCritical ? 'The department head, and the head of the main department above it, get the alarm and can complete a missed one.' : 'Once it closes, nobody on the team can fill it in.'}
        checked={isCritical}
        onChange={onCriticalChange}
      />
      <Collapse open={isCritical}>
        <div className="flex max-w-xs flex-col gap-1.5 pb-3">
          <DayCountInput id="schedule-head-days" label="Head can complete it for" value={headGraceDays} onChange={onHeadGraceDaysChange} />
          <span className="t-meta text-text-muted">Counted after it closes for the team.</span>
        </div>
      </Collapse>
    </div>
  </BuilderSection>
);
