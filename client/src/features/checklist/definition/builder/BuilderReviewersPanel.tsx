import { Route, ShieldCheck } from 'lucide-react';
import { Button } from '../../../../components';
import { ChecklistReviewersField } from '../form/ChecklistReviewersField';
import { BuilderColumns, BuilderSection } from './BuilderSection';
import { STEPS } from './builderModel';
import { HiddenPeopleNotice } from './HiddenPeopleNotice';
import { peopleCount, splitByVisible, type StorePeople } from './useStorePeople';

interface BuilderReviewersPanelProps {
  storeIds: string[];
  reviewerIds: string[];
  onReviewerIdsChange: (ids: string[]) => void;
  people: StorePeople;
  isNew: boolean;
}

const TONE = STEPS[3].tone;

const APPROVAL_PATH = [
  { title: 'Staff send it in', text: 'Once every question is answered.' },
  { title: 'Department head checks it', text: 'No head in that department? This part is skipped.' },
  { title: 'Final OK', text: 'From PC, Admin or anyone you add here. They can also send it back.' },
];

export const BuilderReviewersPanel = ({ storeIds, reviewerIds, onReviewerIdsChange, people, isNew }: BuilderReviewersPanelProps) => {
  const { shown: active, hidden: inactive } = splitByVisible(reviewerIds, people.activePersonIds);
  const hint = [
    active.length > 0 && `${peopleCount(active.length)} picked${isNew ? '. PC is added for you' : ''}`,
    'Optional. PC and Admin can always review',
  ].find(Boolean);
  return (
    <BuilderColumns
      label="How approval works"
      aside={
        <BuilderSection title="How approval works" icon={Route} tone={TONE}>
          <ol className="flex flex-col gap-3">
            {APPROVAL_PATH.map((stage, index) => (
              <li key={stage.title} className="flex items-start gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border text-xs font-bold tabular-nums text-text-secondary" aria-hidden="true">{index + 1}</span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-semibold text-text">{stage.title}</span>
                  <span className="t-meta text-text-muted">{stage.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </BuilderSection>
      }
    >
      {inactive.length > 0 && (
        <HiddenPeopleNotice
          message={`${peopleCount(inactive.length)} ${inactive.length === 1 ? 'is' : 'are'} no longer active and can’t review.`}
          onRemove={() => onReviewerIdsChange(active)}
        />
      )}
      <BuilderSection
        title="Who reviews it"
        hint={hint}
        icon={ShieldCheck}
        tone={TONE}
        aside={reviewerIds.length > 0 && <Button variant="ghost" size="sm" onClick={() => onReviewerIdsChange([])} className="pointer-coarse:min-h-11">Clear all</Button>}
      >
        <ChecklistReviewersField storeIds={storeIds} selected={reviewerIds} onChange={onReviewerIdsChange} />
      </BuilderSection>
    </BuilderColumns>
  );
};
