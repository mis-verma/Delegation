import { describe, expect, it } from "vitest"
import { matchPerson } from "./fuzzyMatch.js"

const person = (id: string, firstName: string, lastName: string | null, email: string) => ({ id, firstName, lastName, email })
const people = [
    person("1", "Ravi", "Sharma", "aravi@x.in"),
    person("2", "Ravi", "Verma", "ravi@x.in"),
    person("3", "Asha", "Negi", "asha.one@x.in"),
    person("4", "Asha", "Negi", "asha.two@x.in"),
]
const found = (text: string) => {
    const { match, confidence } = matchPerson(text, people)
    return [match?.id ?? null, confidence]
}

describe("matchPerson", () => {
    it("reads the template's Name (email) as an exact match", () => {
        expect(found("Ravi Verma (ravi@x.in)")).toEqual(["2", "exact"])
        expect(found("RAVI@X.IN")).toEqual(["2", "exact"])
    })

    it("never swaps an unknown email for a similar one", () => {
        expect(found("vi@x.in")).toEqual([null, "none"])
    })

    it("calls a part of a name, or a name two people share, a guess", () => {
        expect(found("ravi sharma")).toEqual(["1", "exact"])
        expect(found("Ravi")).toEqual(["1", "fuzzy"])
        expect(found("Asha Negi")).toEqual(["3", "fuzzy"])
        expect(found("Nobody")).toEqual([null, "none"])
    })
})
