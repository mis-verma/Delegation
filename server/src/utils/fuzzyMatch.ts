/** "shared" means several fit and nothing tells them apart, so none is picked. */
export type MatchConfidence = "exact" | "fuzzy" | "shared" | "none"
export type Matched<T> = { match: T | null; confidence: MatchConfidence; among: T[] }

export const NO_MATCH: Matched<never> = { match: null, confidence: "none", among: [] }

const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ")

const overlaps = (label: string, needle: string) => label.length > 0 && (label.includes(needle) || needle.includes(label))

/** Keeps the candidates that fit, unless that leaves nobody. */
export const narrow = <T,>(found: T[], fits: (candidate: T) => boolean): T[] => {
    if (found.length < 2) return found
    const fitting = found.filter(fits)
    return fitting.length > 0 ? fitting : found
}

/** The one candidate left, or none when there are several; `among` lists what it was between. */
export const settle = <T,>(found: T[], confidence: "exact" | "fuzzy"): Matched<T> => {
    const [match] = found
    if (!match) return NO_MATCH
    return found.length === 1 ? { match, confidence, among: found } : { match: null, confidence: "shared", among: found }
}

/**
 * Matches a typed name against a list: the same name first, then one that contains the other.
 * `fits` settles a name several share, such as the store the row is for.
 */
export const matchExactOrFuzzy = <T,>(needle: string, candidates: readonly T[], getLabel: (c: T) => string, fits: (c: T) => boolean = () => true): Matched<T> => {
    const n = normalize(needle)
    if (!n) return NO_MATCH
    const exact = candidates.filter((c) => normalize(getLabel(c)) === n)
    if (exact.length > 0) return settle(narrow(exact, fits), "exact")
    return settle(narrow(candidates.filter((c) => overlaps(normalize(getLabel(c)), n)), fits), "fuzzy")
}
