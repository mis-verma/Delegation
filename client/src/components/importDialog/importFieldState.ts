export type IssueTone = 'check' | 'fix';
export type FieldState = 'ok' | IssueTone;

export const ISSUE_TEXT: Record<IssueTone, string> = { check: 'text-late', fix: 'text-danger' };

export const FIELD_RING: Record<FieldState, string> = {
  ok: '',
  check: 'border-transparent ring-2 ring-late/60',
  fix: 'border-transparent ring-2 ring-danger/60',
};

export const IMPORT_INPUT = 'field-box min-w-0';

export const requiredState = (value: string): FieldState => (value.trim() ? 'ok' : 'fix');

/** A name from the file: red when nothing matched it, amber when the match is a guess. */
export const matchState = (value: string, fileText: string | undefined, confidence: 'exact' | 'fuzzy' | 'none'): FieldState => {
  if (!value) return fileText ? 'fix' : 'ok';
  return confidence === 'fuzzy' ? 'check' : 'ok';
};

/** What an empty pick list says: the name from the file when nothing matched it. */
export const blankLabel = (fileText: string | undefined, fallback: string) => (fileText ? `Not found: ${fileText}` : fallback);
