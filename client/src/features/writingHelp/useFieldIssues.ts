import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { checkWriting, startChecker } from './checker';
import { pickIssues, shiftIssues, type WritingIssue } from './issues';
import { namesInApp } from './names';
import { asTypingField, type TypingField } from './typingField';
import { ignoredIssues } from './writingSetting';

/** Long enough that a word is not marked while it is still being typed. */
const PAUSE_MS = 600;
const MAX_LENGTH = 10_000;

interface Checked {
  field: TypingField;
  text: string;
  issues: WritingIssue[];
}

/** The box being typed in and the mistakes in it. Nothing is loaded until someone types. */
export const useFieldIssues = () => {
  const queryClient = useQueryClient();
  const [checked, setChecked] = useState<Checked | null>(null);
  const recheck = useRef<() => void>(() => undefined);

  useEffect(() => {
    let field: TypingField | null = null;
    let timer = 0;
    let round = 0;

    const check = async () => {
      const at = field;
      if (!at) return;
      round += 1;
      const mine = round;
      const text = at.value;
      const raw = text.trim() && text.length <= MAX_LENGTH ? await checkWriting(text) : [];
      if (mine !== round || field !== at || at.value !== text) return;
      setChecked({ field: at, text, issues: pickIssues(text, raw, namesInApp(queryClient), ignoredIssues()) });
    };

    const leave = () => {
      window.clearTimeout(timer);
      round += 1;
      field = null;
      setChecked(null);
    };

    const onFocus = (e: FocusEvent) => {
      const next = asTypingField(e.target);
      if (next === field) return;
      leave();
      field = next;
      // A box that already holds text is checked too, but only once the checker is in use.
      if (next && next.value.trim() && next.dataset.writingChecked) timer = window.setTimeout(() => void check(), 0);
    };

    const onInput = (e: Event) => {
      const typed = asTypingField(e.target);
      if (!typed || typed !== document.activeElement) return;
      field = typed;
      const text = typed.value;
      setChecked((prev) => (prev?.field === typed ? { field: typed, text, issues: shiftIssues(prev.issues, prev.text, text) } : prev));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void check(), PAUSE_MS);
      void startChecker().then((works) => {
        if (!works) return;
        // Two sets of underlines would confuse, so the browser's own steps aside.
        typed.spellcheck = false;
        typed.dataset.writingChecked = 'true';
      });
    };

    recheck.current = () => void check();
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', leave);
    document.addEventListener('input', onInput);
    return () => {
      window.clearTimeout(timer);
      round += 1;
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', leave);
      document.removeEventListener('input', onInput);
    };
  }, [queryClient]);

  return { checked, recheck };
};
