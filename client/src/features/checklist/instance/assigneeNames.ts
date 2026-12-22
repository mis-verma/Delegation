/** "Asha, Ravi +2" for the people on a run. */
export const assigneeNames = (ids: readonly string[], names: Map<string, string>): string => {
  const known = ids.map((id) => names.get(id)).filter((n): n is string => !!n);
  if (known.length === 0) return ids.length === 0 ? 'Nobody assigned' : `${ids.length} ${ids.length === 1 ? 'person' : 'people'}`;
  const shown = known.slice(0, 2).join(', ');
  return known.length > 2 ? `${shown} +${known.length - 2}` : shown;
};
