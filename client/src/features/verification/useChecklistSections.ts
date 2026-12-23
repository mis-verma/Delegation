import { useCallback, useMemo, useState } from 'react';
import { useOrgToday } from '../checklist/useOrgToday';
import { SECTION_SIZE } from './cardGrid';
import { buildDepartmentSections, buildSections, type ChecklistSection } from './checklistSections';
import type { ChecklistRow, GroupBy } from './verificationModel';

export interface ShownSection extends ChecklistSection {
  open: boolean;
  /** The runs on screen. The next one moves up as each is decided. */
  shown: ChecklistRow[];
}

const toggled = (set: ReadonlySet<string>, key: string): ReadonlySet<string> => {
  const next = new Set(set);
  if (!next.delete(key)) next.add(key);
  return next;
};

export const useChecklistSections = (rows: ChecklistRow[], groupBy: GroupBy) => {
  const today = useOrgToday();
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const [full, setFull] = useState<ReadonlySet<string>>(() => new Set());

  const sections = useMemo(
    () => (groupBy === 'date' ? buildSections(rows, today) : buildDepartmentSections(rows)).map((section): ShownSection => {
      const open = !closed.has(section.key);
      return { ...section, open, shown: !open ? [] : full.has(section.key) ? section.rows : section.rows.slice(0, SECTION_SIZE) };
    }),
    [rows, groupBy, today, closed, full],
  );
  const openRows = useMemo(() => sections.flatMap((s) => s.shown), [sections]);

  const toggleSection = useCallback((key: string) => setClosed((prev) => toggled(prev, key)), []);
  const showWholeSection = useCallback((key: string) => setFull((prev) => new Set(prev).add(key)), []);

  return { sections, openRows, toggleSection, showWholeSection };
};
