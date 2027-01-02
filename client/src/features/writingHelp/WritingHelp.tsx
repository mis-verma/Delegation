import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FieldMarks } from './FieldMarks';
import { FixCard } from './FixCard';
import { ignoreKey, type WritingIssue } from './issues';
import { replaceText, type TypingField } from './typingField';
import { useFieldIssues } from './useFieldIssues';
import { ignoreIssue } from './writingSetting';

const issueAtCursor = (field: TypingField, issues: readonly WritingIssue[]) => {
  const at = field.selectionStart;
  if (at === null || at !== field.selectionEnd) return undefined;
  return issues.find((i) => at >= i.start && at <= i.end);
};

/**
 * Spelling and grammar help in every text box of the app. Mistakes get a wavy underline, red for spelling and blue for
 * grammar; pressing one offers the fix. Ctrl or Cmd with the full stop applies the first fix at the cursor.
 */
export const WritingHelp = () => {
  const { checked, recheck } = useFieldIssues();
  const [openAt, setOpenAt] = useState<number | null>(null);
  const field = checked?.field;
  const issues = checked?.issues;
  const open = issues?.find((i) => i.start === openAt);
  const close = useCallback(() => setOpenAt(null), []);

  useEffect(() => {
    if (!field || !issues?.length) return;
    const onClick = () => setOpenAt(issueAtCursor(field, issues)?.start ?? null);
    const onKeyDown = (event: Event) => {
      const e = event as KeyboardEvent;
      if (e.key !== '.' || !(e.ctrlKey || e.metaKey)) return;
      const issue = issueAtCursor(field, issues);
      if (!issue) return;
      e.preventDefault();
      replaceText(field, issue.start, issue.end, issue.fixes[0]);
    };
    field.addEventListener('click', onClick);
    field.addEventListener('keydown', onKeyDown);
    field.addEventListener('input', close);
    return () => {
      field.removeEventListener('click', onClick);
      field.removeEventListener('keydown', onKeyDown);
      field.removeEventListener('input', close);
    };
  }, [field, issues, close]);

  if (!checked || checked.issues.length === 0) return null;

  return createPortal(
    <>
      <FieldMarks field={checked.field} text={checked.text} issues={checked.issues} />
      {open && (
        <FixCard
          issue={open}
          onClose={close}
          onFix={(fix) => {
            close();
            replaceText(checked.field, open.start, open.end, fix);
          }}
          onIgnore={() => {
            close();
            ignoreIssue(ignoreKey(open));
            recheck.current();
          }}
        />
      )}
      <span className="sr-only" role="status">
        {checked.issues.length === 1 ? '1 writing mistake marked' : `${checked.issues.length} writing mistakes marked`}
      </span>
    </>,
    document.body,
  );
};
