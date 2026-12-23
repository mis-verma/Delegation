
export type MatchConfidence = "exact" | "fuzzy" | "none"

const normalize = (s: string) => s.trim().toLowerCase()

export const looksLikeEmail = (s: string) => /\S+@\S+\.\S+/.test(s)

export const matchExactOrFuzzy = <T,>(
    needle: string,
    candidates: T[],
    getLabel: (c: T) => string,
): { match: T | null; confidence: MatchConfidence } => {
    const n = normalize(needle)
    if (!n) return { match: null, confidence: "none" }
    const exact = candidates.find((c) => normalize(getLabel(c)) === n)
    if (exact) return { match: exact, confidence: "exact" }
    const fuzzy = candidates.find((c) => {
        const label = normalize(getLabel(c))
        return label.length > 0 && (label.includes(n) || n.includes(label))
    })
    if (fuzzy) return { match: fuzzy, confidence: "fuzzy" }
    return { match: null, confidence: "none" }
}

export type MatchablePerson = { email: string; firstName: string; lastName: string | null }

const EMAIL = /[^\s()<>,;]+@[^\s()<>,;]+\.[^\s()<>,;]+/

export const personLabel = (p: Pick<MatchablePerson, "firstName" | "lastName">) => `${p.firstName} ${p.lastName ?? ""}`.trim()

/**
 * Finds a person by email, or by name when there is none. The templates list people as "Name (email)".
 * An email matches exactly or not at all; a full name that several people share is only a guess.
 */
export const matchPerson = <T extends MatchablePerson>(text: string, people: T[]): { match: T | null; confidence: MatchConfidence } => {
    const email = EMAIL.exec(text)?.[0]
    if (email) {
        const match = people.find((p) => normalize(p.email) === normalize(email)) ?? null
        return { match, confidence: match ? "exact" : "none" }
    }
    const found = matchExactOrFuzzy(text, people, personLabel)
    const shared = found.confidence === "exact" && people.filter((p) => normalize(personLabel(p)) === normalize(text)).length > 1
    return shared ? { ...found, confidence: "fuzzy" } : found
}
