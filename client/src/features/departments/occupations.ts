import type { Department } from '../../api/departments';

type Source = Pick<Department, 'id' | 'name' | 'parentId' | 'occupations'>;

/** What a person in this department can be: its own occupations first, then those of the department around it. */
export const occupationOptions = (departments: readonly Source[], departmentId: string | null | undefined) => {
  const own = departments.find((d) => d.id === departmentId);
  const parent = own?.parentId ? departments.find((d) => d.id === own.parentId) : undefined;
  const sources = [own, parent].filter((d): d is Source => !!d?.occupations?.length);
  return sources.flatMap((d) => d.occupations!.map((o) => ({ value: o.id, label: o.name, group: sources.length > 1 ? d.name : undefined })));
};

/** The occupation someone keeps when they move: the same one if it still fits, else the one with the same name there. */
export const occupationAfterMove = (departments: readonly Source[], occupationId: string, toDepartmentId: string): string => {
  if (!occupationId) return '';
  const choices = occupationOptions(departments, toDepartmentId);
  if (choices.some((o) => o.value === occupationId)) return occupationId;
  const name = occupationNames(departments).get(occupationId)?.toLowerCase();
  return choices.find((o) => o.label.toLowerCase() === name)?.value ?? '';
};

export const occupationNames = (departments: readonly Pick<Department, 'occupations'>[]): Map<string, string> =>
  new Map(departments.flatMap((d) => (d.occupations ?? []).map((o) => [o.id, o.name])));
