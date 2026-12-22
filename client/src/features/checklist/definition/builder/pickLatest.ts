/** Keeps the newest `max` picks, so one tap too many swaps out the oldest instead of being ignored. */
export const pickLatest = (before: readonly number[], after: readonly number[], max: number): number[] => {
  const kept = before.filter((day) => after.includes(day));
  const added = after.filter((day) => !before.includes(day));
  return [...kept, ...added].slice(-max);
};
