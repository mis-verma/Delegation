import { BellRing, Camera, Check, Info, MessageSquareText, TicketPlus, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { ToggleChip } from '../../../../components';
import { cn } from '@/lib/utils';
import type { ChecklistConditionalAction } from '../../../../api/checklistDefinitions';
import type { ItemDraft } from '../itemDraft';
import { useAuditBuilder } from './embeddedBuilder';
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
  const audit = useAuditBuilder();
  const toggle = (value: ChecklistConditionalAction) =>
    onChange(actions.includes(value) ? actions.filter((action) => action !== value) : [...actions, value]);
  return (
    <SettingRow
      label={
        <>
          <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-white', tile)} aria-hidden="true">
            <AnswerIcon size={12} />
          </span>
          If {answer}
        </>
      }
    >
      <div role="group" aria-label={`When the answer is ${answer}`} className="grid w-full grid-cols-2 gap-2 @md:flex @md:flex-wrap">
        {ACTIONS.filter(({ value }) => !audit || value !== 'ASK_REASON').map(({ value, label, hint, icon: Icon }) => {
          const on = actions.includes(value);
          const ChipIcon = on ? Check : Icon;
          return (
            <ToggleChip key={value} on={on} onClick={() => toggle(value)}>
              <ChipIcon size={14} aria-hidden />
              <span title={hint}>{label}</span>
            </ToggleChip>
          );
        })}
      </div>
    </SettingRow>
  );
};

const ruleNotes = (draft: ItemDraft, audit: boolean) => {
  const { yes, no } = booleanLabelsOf(draft);
  const hasYes = draft.yesActions.length > 0;
  const hasNo = draft.noActions.length > 0;
  const alertsOnGood = draft.yesActions.includes('CREATE_ISSUE') || draft.yesActions.includes('NOTIFY_AREA_MANAGER');
  return [
    { show: !audit && hasYes !== hasNo, warn: false, text: `Answering ${hasYes ? yes : no} lowers the score, even with a reason or photo.` },
    { show: !audit && hasYes && hasNo, warn: false, text: 'Both answers have a follow-up, so neither lowers the score.' },
    { show: alertsOnGood, warn: true, text: `This raises a ticket or alert when the answer is ${yes}. Is that right?` },
  ].filter((note) => note.show);
};

export const FollowUpRules = ({ draft, onChange }: { draft: ItemDraft; onChange: (patch: Partial<ItemDraft>) => void }) => {
  const { yes, no } = booleanLabelsOf(draft);
  const notes = ruleNotes(draft, useAuditBuilder());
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
