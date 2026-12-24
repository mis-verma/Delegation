import { matchExactOrFuzzy, narrow, NO_MATCH, settle, type Matched } from "./fuzzyMatch.js"

export type OrgPlace = { storeId?: string | null; departmentId?: string | null }
export type MatchablePerson = OrgPlace & { name: string; email: string }
export type MatchableDepartment = { name: string; shortName: string; storeId: string | null }

const EMAIL = /[^\s()<>,;]+@[^\s()<>,;]+\.[^\s()<>,;]+/

export const personLabel = (p: { firstName: string; lastName: string | null }) => `${p.firstName} ${p.lastName ?? ""}`.trim()

/** How far a person is from the given place: same store and department, same store, same department, elsewhere. */
const fitOf = (person: OrgPlace, place: OrgPlace) =>
    (place.storeId && person.storeId === place.storeId ? 2 : 0) + (place.departmentId && person.departmentId === place.departmentId ? 1 : 0)

/**
 * Finds one person by email, or by name when there is none. The templates list people as "Name (email)".
 * A name several people share is settled by the store and department given with it, and is never guessed.
 */
export const matchPerson = <T extends MatchablePerson>(text: string, people: readonly T[], place: OrgPlace = {}): Matched<T> => {
    const email = EMAIL.exec(text)?.[0]?.toLowerCase()
    if (email) return settle(people.filter((p) => p.email.trim().toLowerCase() === email), "exact")
    const best = Math.max(0, ...people.filter((p) => matchExactOrFuzzy(text, [p], (c) => c.name).match).map((p) => fitOf(p, place)))
    return matchExactOrFuzzy(text, people, (p) => p.name, (p) => fitOf(p, place) === best)
}

const words = (text: string) => text.toLowerCase().split(/[\s\-–—·›|/,:()]+/).filter(Boolean)
/** Neither the dash nor the word order matters: "Rohru - Sales" is "Sales · Rohru". */
const wordKey = (text: string) => words(text).sort().join(" ")

/** Finds one department by its full name, or by its short name inside the store given with it. */
export const matchDepartment = <T extends MatchableDepartment>(text: string, departments: readonly T[], storeId?: string | null): Matched<T> => {
    const needle = wordKey(text)
    if (!needle) return NO_MATCH
    const full = departments.filter((d) => wordKey(d.name) === needle)
    if (full.length === 1) return settle(full, "exact")
    const inStore = (d: T) => !!storeId && d.storeId === storeId
    const short = departments.filter((d) => wordKey(d.shortName) === needle)
    if (short.length > 0) return settle(narrow(short, inStore), "exact")
    return matchExactOrFuzzy(words(text).join(" "), departments, (d) => words(d.name).join(" "), inStore)
}

type RowText = { person?: string; department?: string }

/** Reads the two cells together, so each settles what the other leaves open: "Sales" is the one the named person is in. */
export const matchPersonAndDepartment = <P extends MatchablePerson, D extends MatchableDepartment & { id: string }>(
    text: RowText,
    people: readonly P[],
    departments: readonly D[],
    storeId?: string | null,
): { person: Matched<P>; department: Matched<D> } => {
    const department = matchDepartment(text.department ?? "", departments, storeId)
    const person = matchPerson(text.person ?? "", people, { storeId, departmentId: department.match?.id })
    if (department.confidence !== "shared" || !person.match) return { person, department }
    return { person, department: matchDepartment(text.department ?? "", departments, person.match.storeId) }
}
