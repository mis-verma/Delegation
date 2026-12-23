import { cn } from '@/lib/utils';
import { SHEET_ENTRY_CLASS, SHEET_HINT_CLASS, SHEET_LIST_CLASS, SHEET_SUBHEAD_CLASS } from '../../../../components/importDialog';
import { ANSWER_TYPES, DEFAULT_ANSWER_TYPE, NOT_IN_SHEET } from './answerTypes';

/** The words the sheet's Answer column understands. */
export const QuestionTypesGuide = () => (
  <div className="flex flex-col gap-1.5">
    <h4 className={SHEET_SUBHEAD_CLASS}>
      Answer types <span className="font-normal text-text-muted">· empty = {DEFAULT_ANSWER_TYPE.short}</span>
    </h4>
    <ul className={cn(SHEET_LIST_CLASS, 'sm:grid-cols-2 lg:grid-cols-3')}>
      {ANSWER_TYPES.map((t) => (
        <li key={t.value} className={SHEET_ENTRY_CLASS} title={t.sheetText}>
          <span className="t-meta font-display font-bold text-text">
            <span className="sm:hidden">{t.short}</span>
            <span className="hidden sm:inline">{t.sheetText}</span>
          </span>
          <span className={SHEET_HINT_CLASS}>{t.hint}</span>
        </li>
      ))}
    </ul>
    <p className="t-meta text-text-muted">
      <span className="sm:hidden">{NOT_IN_SHEET.short}</span>
      <span className="hidden sm:inline">{NOT_IN_SHEET.full}</span>
    </p>
  </div>
);
