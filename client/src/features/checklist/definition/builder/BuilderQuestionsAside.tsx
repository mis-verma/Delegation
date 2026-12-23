import { useState } from 'react';
import { Plus, Smartphone } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PANEL_CLASS, SlidingTabs, type SlidingTabOption } from '../../../../components';
import { QuestionTypePalette } from './QuestionTypePalette';
import { useEmbeddedBuilder } from './embeddedBuilder';
import { ChecklistPhonePreview } from './ChecklistPhonePreview';
import type { ItemDraft } from '../itemDraft';
import type { QuestionTypeEntry } from './questionTypes';

type AsideTab = 'add' | 'preview';

const TABS: SlidingTabOption<AsideTab>[] = [
  { value: 'add', label: 'Add', icon: Plus },
  { value: 'preview', label: 'Preview', icon: Smartphone },
];

const ASIDE_HEIGHT = {
  page: 'top-24 max-h-[calc(100dvh_-_11.5rem)]',
  popup: 'top-4 max-h-[calc(min(90dvh,54rem)_-_16.5rem)]',
} as const;

interface BuilderQuestionsAsideProps {
  onPick: (entry: QuestionTypeEntry) => void;
  name: string;
  itemDrafts: ItemDraft[];
  activeKey: string | null;
}

export const BuilderQuestionsAside = ({ onPick, name, itemDrafts, activeKey }: BuilderQuestionsAsideProps) => {
  const [tab, setTab] = useState<AsideTab>('add');
  const embedded = useEmbeddedBuilder();

  return (
    <aside
      aria-label="Add and preview questions"
      className={cn(PANEL_CLASS, 'sticky hidden min-h-0 flex-col gap-3 border-border/60 p-3 @3xl/step:flex', ASIDE_HEIGHT[embedded ? 'popup' : 'page'])}
    >
      <SlidingTabs<AsideTab> label="Add or preview" value={tab} options={TABS} onChange={setTab} size="sm" fill className="shrink-0" />
      {tab === 'add' ? (
        <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar"><QuestionTypePalette onPick={onPick} /></div>
      ) : (
        <ChecklistPhonePreview name={name} itemDrafts={itemDrafts} activeKey={activeKey} className="min-h-0 flex-1" />
      )}
    </aside>
  );
};
