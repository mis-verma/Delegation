/** The assigned people a search found, so a card can say whose name brought it up. */
export const foundPeople = <P extends { name: string }>(ids: readonly string[], people: ReadonlyMap<string, P> | undefined, term: string): string[] =>
  term && people ? ids.filter((id) => people.get(id)?.name.toLowerCase().includes(term)) : [];

/** "Ravi Sharma", or "Ravi Sharma +2" when the search found more of them. */
export const foundLabel = (found: readonly string[], people: ReadonlyMap<string, { name: string }> | undefined): string | null => {
  const first = found.length > 0 ? people?.get(found[0])?.name : undefined;
  return first ? `${first}${found.length > 1 ? ` +${found.length - 1}` : ''}` : null;
};
