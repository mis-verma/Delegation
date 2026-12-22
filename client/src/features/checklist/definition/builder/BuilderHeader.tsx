import { ArrowLeft } from 'lucide-react';
import { plural } from '../../checklistDisplay';
import { DefinitionStatePill } from '../DefinitionStatePill';
import { definitionState } from '../definitionState';
import type { ChecklistDefinition } from '../../../../api/checklistDefinitions';

interface BuilderHeaderProps {
  name: string;
  existing?: ChecklistDefinition;
  copySource?: ChecklistDefinition;
  onBack: () => void;
}

const subtitleOf = ({ existing, copySource }: Pick<BuilderHeaderProps, 'existing' | 'copySource'>) =>
  [
    existing && `Version ${existing.version} · ${plural(existing.storeIds.length, 'store')}`,
    copySource && `Copy of "${copySource.name}". Give it its own name, then save.`,
    'Fill in the six steps. You can save a draft any time.',
  ].find(Boolean);

export const BuilderHeader = ({ name, existing, copySource, onBack }: BuilderHeaderProps) => (
  <div className="flex min-w-0 items-center gap-2 sm:gap-3">
    <button
      type="button"
      onClick={onBack}
      aria-label="Back to Recurring Checklists"
      title="Back to Recurring Checklists"
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-secondary outline-none transition-colors duration-150 hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40"
    >
      <ArrowLeft size={18} aria-hidden="true" />
    </button>
    <div className="flex min-w-0 flex-1 flex-col">
      <h1 className="line-clamp-2 t-section font-display font-bold leading-snug text-text">{name.trim() || existing?.name || 'New checklist'}</h1>
      <p className="hidden t-meta text-text-muted sm:block">{subtitleOf({ existing, copySource })}</p>
    </div>
    {existing && <DefinitionStatePill state={definitionState(existing)} />}
  </div>
);
