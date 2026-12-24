import { describe, expect, it } from "vitest"
import { matchExactOrFuzzy } from "./fuzzyMatch.js"
import { matchDepartment, matchPerson, matchPersonAndDepartment, type OrgPlace } from "./orgMatch.js"

const person = (id: string, name: string, email: string, storeId: string, departmentId: string) => ({ id, name, email, storeId, departmentId })
const people = [
    person("1", "Ravi Sharma", "aravi@x.in", "rohru", "sales-r"),
    person("2", "Ravi Verma", "ravi@x.in", "solan", "sales-s"),
    person("3", "Asha Negi", "asha.one@x.in", "rohru", "sales-r"),
    person("4", "Asha Negi", "asha.two@x.in", "solan", "sales-s"),
    person("5", "Asha Negi", "asha.three@x.in", "rohru", "accounts-r"),
    person("6", "Mohan", "mohan@x.in", "rohru", "sales-r"),
]
const found = (text: string, place?: OrgPlace) => {
    const { match, confidence } = matchPerson(text, people, place)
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

    it("picks nobody when several people share the name", () => {
        expect(found("Asha Negi")).toEqual([null, "shared"])
        expect(found("Ravi")).toEqual([null, "shared"])
    })

    it("tells people with one name apart by store, then department", () => {
        expect(found("Asha Negi", { storeId: "solan" })).toEqual(["4", "exact"])
        expect(found("Asha Negi", { storeId: "rohru" })).toEqual([null, "shared"])
        expect(found("asha  negi", { storeId: "rohru", departmentId: "accounts-r" })).toEqual(["5", "exact"])
        expect(found("Asha Negi", { storeId: "rampur" })).toEqual([null, "shared"])
        expect(found("Ravi", { storeId: "solan" })).toEqual(["2", "fuzzy"])
    })

    it("still finds one person from part of a name", () => {
        expect(found("ravi sharma")).toEqual(["1", "exact"])
        expect(found("Mohan Lal")).toEqual(["6", "fuzzy"])
        expect(found("Nobody")).toEqual([null, "none"])
        expect(found(" ")).toEqual([null, "none"])
    })
})

const departments = [
    { id: "sr", name: "Sales · Rohru", shortName: "Sales", storeId: "rohru" },
    { id: "ss", name: "Sales · Solan", shortName: "Sales", storeId: "solan" },
    { id: "ar", name: "Accounts · Rohru", shortName: "Accounts", storeId: "rohru" },
    { id: "hr", name: "HR", shortName: "HR", storeId: null },
]
const team = (text: string, storeId?: string) => {
    const { match, confidence } = matchDepartment(text, departments, storeId)
    return [match?.id ?? null, confidence]
}

describe("matchDepartment", () => {
    it("reads the old joined names in any order", () => {
        for (const text of ["Sales · Rohru", "Sales – Rohru", "sales-rohru", "Rohru Sales", "Sales (Rohru)"]) expect(team(text)).toEqual(["sr", "exact"])
    })

    it("needs the store when a short name is used in several", () => {
        expect(team("Sales")).toEqual([null, "shared"])
        expect(team("Sales", "solan")).toEqual(["ss", "exact"])
        expect(team("Accounts")).toEqual(["ar", "exact"])
        expect(team("HR", "solan")).toEqual(["hr", "exact"])
    })

    it("guesses only when one fits", () => {
        expect(team("Account")).toEqual(["ar", "fuzzy"])
        expect(team("Rohru")).toEqual([null, "shared"])
        expect(team("Security")).toEqual([null, "none"])
    })
})

describe("matchPersonAndDepartment", () => {
    const both = (text: { person?: string; department?: string }) => {
        const { person: p, department: d } = matchPersonAndDepartment(text, people, departments)
        return [p.match?.id ?? null, d.match?.id ?? null]
    }

    it("takes the department from the store the person works at", () => {
        expect(both({ person: "Ravi Verma", department: "Sales" })).toEqual(["2", "ss"])
    })

    it("leaves both open when nothing settles them", () => {
        expect(both({ person: "Asha Negi", department: "Sales" })).toEqual([null, null])
        expect(both({})).toEqual([null, null])
    })
})

describe("matchExactOrFuzzy", () => {
    const lists = [{ id: "1", name: "Opening", store: "rohru" }, { id: "2", name: "Opening", store: "solan" }, { id: "3", name: "Closing round", store: "solan" }]
    it("never picks the first of several with one name", () => {
        expect(matchExactOrFuzzy("opening", lists, (l) => l.name)).toMatchObject({ match: null, confidence: "shared" })
        expect(matchExactOrFuzzy("opening", lists, (l) => l.name, (l) => l.store === "solan").match?.id).toBe("2")
        expect(matchExactOrFuzzy("closing", lists, (l) => l.name)).toMatchObject({ match: { id: "3" }, confidence: "fuzzy" })
    })
})
