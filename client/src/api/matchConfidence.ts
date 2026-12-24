/** How a name in a file was matched. `shared` means several have it, so no one was picked. */
export type MatchConfidence = 'exact' | 'fuzzy' | 'shared' | 'none';
