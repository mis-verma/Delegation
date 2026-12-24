import { describe, expect, it } from 'vitest';
import { Tag, Wrench } from 'lucide-react';
import { LABEL_ICON_KEYS } from '../../../server/src/modules/tags/labelIcons';
import { LABEL_ICONS, labelIconOf, suggestedLabelIcon } from './labelIcons';

describe('label icons', () => {
  it('offers exactly the icons the server accepts', () => {
    expect(LABEL_ICONS.map((entry) => entry.key).sort()).toEqual([...LABEL_ICON_KEYS].sort());
  });

  it('draws the plain tag for a label with no icon or an unknown one', () => {
    expect(labelIconOf({ icon: 'wrench' })).toBe(Wrench);
    expect(labelIconOf({ icon: null })).toBe(Tag);
    expect(labelIconOf({ icon: 'gone' })).toBe(Tag);
    expect(labelIconOf({})).toBe(Tag);
  });

  it('suggests an icon from a whole word in the name', () => {
    expect(suggestedLabelIcon('AC Repair')).toBe('wrench');
    expect(suggestedLabelIcon('IT')).toBe('monitor');
    expect(suggestedLabelIcon('Kitty party')).toBe('tag');
    expect(suggestedLabelIcon('')).toBe('tag');
  });
});
