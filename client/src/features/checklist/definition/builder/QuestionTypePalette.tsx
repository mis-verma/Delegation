import { memo } from 'react';
import { QUESTION_TYPES, QUESTION_GROUPS, GROUP_TILE, type QuestionTypeEntry } from './questionTypes';

export const QuestionTypePalette = memo(function QuestionTypePalette({ onPick }: { onPick: (entry: QuestionTypeEntry) => void }) {
  return (
    <div className="flex flex-col gap-3">
      {QUESTION_GROUPS.map((group) => (
        <section key={group.id} className="flex flex-col gap-1" aria-label={group.label}>
          <h4 className="px-2 t-meta font-display font-semibold text-text-muted">{group.label}</h4>
          <div className="flex flex-col">
            {QUESTION_TYPES.filter((t) => t.group === group.id).map((entry) => {
              const Icon = entry.icon;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onPick(entry)}
                  aria-label={`Add a ${entry.label} question`}
                  title={entry.hint}
                  className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-sm font-display font-medium text-text-secondary outline-none transition-colors duration-150 hover:bg-surface-hover hover:text-text active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:min-h-11"
                >
                  <span className={`flex size-7 shrink-0 items-center justify-center rounded-full ${GROUP_TILE[entry.group]}`}>
                    <Icon size={14} aria-hidden />
                  </span>
                  {entry.label}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
});
