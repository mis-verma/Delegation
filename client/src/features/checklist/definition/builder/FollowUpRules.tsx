import { BellRing, Camera, Check, Info, MessageSquareText, TicketPlus, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { ToggleChip } from '../../../../components';
import { cn } from '@/lib/utils';
import type { ChecklistConditionalAction } from '../../../../api/checklistDefinitions';
import type { ItemDraft } from '../itemDraft';
import { PhotoSourceChips } from './PhotoRulesPanel';
import { SettingRow } from './SettingRow';
import { booleanLabelsOf, needsFollowUpPhoto } from './questionSettings';

const ACTIONS: { value: ChecklistConditionalAction; label: string; hint: string; icon: LucideIcon }[] = [
  { value: 'REQUIRE_PHOTO', label: 'Photo', hint: 'Staff must attach a photo', icon: Camera },
  { value: 'ASK_REASON', label: 'Reason', hint: 'Staff type a short reason', icon: MessageSquareText },
  { value: 'CREATE_ISSUE', label: 'Ticket', hint: 'A ticket is created for you', icon: TicketPlus },
  { value: 'NOTIFY_AREA_MANAGER', label: 'Alert manager', hint: 'The area manager is told straight away', icon: BellRing },
];

const ANSWER_TONE = {
  yes: { icon: Check, tile: 'bg-success-strong' },
  no: { icon: X, tile: 'bg-danger' },
} as const;

const AnswerRules = ({ side, answer, actions, onChange }: {
  side: keyof typeof ANSWER_TONE;
  answer: string;
  actions: ChecklistConditionalAction[];
  onChange: (actions: ChecklistConditionalAction[]) => void;
}) => {
  const { icon: AnswerIcon, tile } = ANSWER_TONE[side];
  const toggle = (value: ChecklistConditionalAction) =>
    onChange(actions.includes(value) ? actions.filter((action) => action !== value) : [...actions, value]);
  return (
    <SettingRow
      label={
        <>
          <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-md text-white', tile)} aria-hidden="true">
            <AnswerIcon size={12} strokeWidth={3} />
          </span>
          If {answer}
        </>
      }
    >
      <div role="group" aria-label={`When the answer is ${answer}`} className="grid w-full grid-cols-2 gap-2 @md:flex @md:flex-wrap">
        {ACTIONS.map(({ value, label, hint, icon: Icon }) => {
          const on = actions.includes(value);
          const ChipIcon = on ? Check : Icon;
          return (
            <ToggleChip key={value} on={on} onClick={() => toggle(value)}>
              <ChipIcon size={14} strokeWidth={on ? 2.75 : 2} aria-hidden />
              <span title={hint}>{label}</span>
            </ToggleChip>
          );
        })}
      </div>
    </SettingRow>
  );
};

const ruleNotes = (draft: ItemDraft) => {
  const { yes, no } = booleanLabelsOf(draft);
  const hasYes = draft.yesActions.length > 0;
  const hasNo = draft.noActions.length > 0;
  const alertsOnGood = draft.yesActions.includes('CREATE_ISSUE') || draft.yesActions.includes('NOTIFY_AREA_MANAGER');
  return [
    { show: hasYes !== hasNo, warn: false, text: `Answering ${hasYes ? yes : no} counts against compliance, even with a reason or photo.` },
    { show: hasYes && hasNo, warn: false, text: 'Both answers have rules, so neither one counts against compliance. Staff always see a follow-up.' },
    { show: alertsOnGood, warn: true, text: `A ticket or alert on ${yes} is unusual. Check this is what you want.` },
  ].filter((note) => note.show);
};

export const FollowUpRules = ({ draft, onChange }: { draft: ItemDraft; onChange: (patch: Partial<ItemDraft>) => void }) => {
  const { yes, no } = booleanLabelsOf(draft);
  const notes = ruleNotes(draft);
  return (
    <>
      <AnswerRules side="yes" answer={yes} actions={draft.yesActions} onChange={(yesActions) => onChange({ yesActions })} />
      <AnswerRules side="no" answer={no} actions={draft.noActions} onChange={(noActions) => onChange({ noActions })} />
      {needsFollowUpPhoto(draft) && (
        <SettingRow label="Photo source">
          <PhotoSourceChips live={draft.requiresLivePhoto} onChange={(requiresLivePhoto) => onChange({ requiresLivePhoto })} />
        </SettingRow>
      )}
      {notes.length > 0 && (
        <ul className="flex flex-col gap-1.5 py-3">
          {notes.map(({ text, warn }) => {
            const NoteIcon = warn ? TriangleAlert : Info;
            return (
              <li key={text} className={cn('flex items-start gap-1.5 t-meta', warn ? 'text-warning' : 'text-text-secondary')}>
                <span className="flex h-lh shrink-0 items-center"><NoteIcon size={14} aria-hidden /></span>
                {text}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
};
