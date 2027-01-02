export type TypingField = HTMLTextAreaElement | HTMLInputElement;

/**
 * Long text boxes are checked unless they say no, such as a box for pasting rows. One-line boxes mostly hold names,
 * numbers and codes, so only those that ask for it are checked.
 */
export const asTypingField = (target: EventTarget | null): TypingField | null => {
  const checked = target instanceof HTMLTextAreaElement
    ? target.dataset.writingHelp !== 'off'
    : target instanceof HTMLInputElement && target.type === 'text' && target.dataset.writingHelp === 'on';
  if (!checked) return null;
  const field = target as TypingField;
  return field.readOnly || field.disabled ? null : field;
};

/** Puts a fix in as if it were typed, so the form notices and Undo works. */
export const replaceText = (field: TypingField, start: number, end: number, text: string) => {
  field.focus();
  field.setSelectionRange(start, end);
  // Deprecated, but still the only way that keeps the browser's own Undo.
  const typed = text ? document.execCommand('insertText', false, text) : document.execCommand('delete');
  if (typed) return;
  const value = field.value.slice(0, start) + text + field.value.slice(end);
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.setSelectionRange(start + text.length, start + text.length);
};

const COPIED = [
  'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontStretch', 'fontFeatureSettings', 'fontVariantNumeric', 'lineHeight', 'letterSpacing', 'wordSpacing',
  'textTransform', 'textIndent', 'textAlign', 'direction', 'tabSize',
  'overflowWrap', 'wordBreak', 'lineBreak', 'hyphens', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
] as const;

/** Lays text out exactly as the box does, so a mark falls under its word. */
export const copyTextLayout = (field: TypingField, copy: HTMLElement) => {
  const style = getComputedStyle(field);
  for (const key of COPIED) copy.style[key] = style[key];
  copy.style.width = `${field.clientWidth}px`;
  if (field instanceof HTMLInputElement) {
    copy.style.whiteSpace = 'pre';
    const inner = field.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    copy.style.lineHeight = `${inner}px`;
  } else {
    copy.style.whiteSpace = 'pre-wrap';
    // After white-space, which resets part of it. Titles spread their words evenly over the lines, and the marks must follow.
    copy.style.setProperty('text-wrap-style', style.getPropertyValue('text-wrap-style'));
  }
};

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The inside of the box, and the part of it that is not scrolled out of sight. */
export const fieldBoxes = (field: TypingField): { inside: Box; seen: Box } => {
  const rect = field.getBoundingClientRect();
  const left = rect.left + field.clientLeft;
  const top = rect.top + field.clientTop;
  const inside = { left, top, right: left + field.clientWidth, bottom: top + field.clientHeight };
  const seen = { ...inside };
  for (let parent = field.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(parent);
    if (overflowX === 'visible' && overflowY === 'visible') continue;
    const clip = parent.getBoundingClientRect();
    seen.left = Math.max(seen.left, clip.left);
    seen.top = Math.max(seen.top, clip.top);
    seen.right = Math.min(seen.right, clip.right);
    seen.bottom = Math.min(seen.bottom, clip.bottom);
  }
  return { inside, seen };
};
