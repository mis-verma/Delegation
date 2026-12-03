import { ChecklistReviewersField } from '../form/ChecklistReviewersField';
import { ArrowRight } from 'lucide-react';
import { IconChip } from '../../../../components';
import { HiddenPeopleNotice } from './HiddenPeopleNotice';
import { peopleCount, splitByVisible, type StorePeople } from './useStorePeople';

interface BuilderReviewersPanelProps {
  storeIds: string[];
  reviewerIds: string[];
  onReviewerIdsChange: (ids: string[]) => void;
  people: StorePeople;
  isNew: boolean;
}

export const BuilderReviewersPanel = ({ storeIds, reviewerIds, onReviewerIdsChange, people, isNew }: BuilderReviewersPanelProps) => {
  const { shown: active, hidden: inactive } = splitByVisible(reviewerIds, people.activePersonIds);
  return (
    <div className="flex flex-col gap-5">
      {inactive.length > 0 && (
        <HiddenPeopleNotice
          message={`${peopleCount(inactive.length)} ${inactive.length === 1 ? 'is' : 'are'} no longer active and can't review.`}
          onRemove={() => onReviewerIdsChange(active)}
        />
      )}
      <div className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <IconChip icon={false} label="Department head" />
        <ArrowRight size={14} className="text-text-muted" aria-hidden />
        <IconChip icon={false} label="PC" />
        <span className="t-meta text-text-muted">Every run goes here first. With no head, it goes straight to PC.</span>
      </div>
      <ChecklistReviewersField
        hideTitle
        storeIds={storeIds}
        selected={reviewerIds}
        onChange={onReviewerIdsChange}
        isNew={isNew}
      />
      </div>
    </div>
  );
};
